const { getDb } = require('../database');
const { sanitizeText, parsePositiveInt } = require('../middleware/validate');

function getDashboardStats(req, res) {
    try {
        const db = getDb();
        const totalUsers = db.prepare('SELECT COUNT(*) AS count FROM users').get().count;
        const totalSeekers = db.prepare("SELECT COUNT(*) AS count FROM users WHERE role = 'seeker'").get().count;
        const totalRecruiters = db.prepare("SELECT COUNT(*) AS count FROM users WHERE role = 'recruiter'").get().count;
        const totalJobs = db.prepare('SELECT COUNT(*) AS count FROM jobs').get().count;
        const openJobs = db.prepare("SELECT COUNT(*) AS count FROM jobs WHERE status = 'Open'").get().count;
        const totalCompanies = db.prepare('SELECT COUNT(*) AS count FROM companies').get().count;
        const totalApplications = db.prepare('SELECT COUNT(*) AS count FROM applications').get().count;
        const pendingApplications = db.prepare("SELECT COUNT(*) AS count FROM applications WHERE status = 'Pending'").get().count;
        const shortlistedApplications = db.prepare("SELECT COUNT(*) AS count FROM applications WHERE status = 'Shortlisted'").get().count;
        const acceptedApplications = db.prepare("SELECT COUNT(*) AS count FROM applications WHERE status = 'Accepted'").get().count;

        return res.json({
            stats: {
                totalUsers,
                totalSeekers,
                totalRecruiters,
                totalJobs,
                openJobs,
                totalCompanies,
                totalApplications,
                pendingApplications,
                shortlistedApplications,
                acceptedApplications
            }
        });
    } catch (err) {
        console.error('getDashboardStats error:', err);
        return res.status(500).json({ error: 'Failed to load admin statistics.' });
    }
}

function listUsers(req, res) {
    try {
        const db = getDb();
        const role = sanitizeText(req.query.role || '', 20);
        const search = sanitizeText(req.query.q || '', 100);

        const clauses = [];
        const params = [];

        if (role && role !== 'All') {
            clauses.push('u.role = ?');
            params.push(role);
        }
        if (search) {
            clauses.push('(LOWER(u.username) LIKE LOWER(?) OR LOWER(u.full_name) LIKE LOWER(?) OR LOWER(u.email) LIKE LOWER(?))');
            const like = `%${search}%`;
            params.push(like, like, like);
        }

        const whereSql = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';

        const users = db
            .prepare(
                `SELECT
                    u.id, u.username, u.full_name, u.email, u.role, u.location, u.is_active, u.created_at,
                    c.name AS company_name
                 FROM users u
                 LEFT JOIN companies c ON c.recruiter_id = u.id
                 ${whereSql}
                 ORDER BY u.created_at DESC, u.id DESC`
            )
            .all(...params);

        return res.json({
            users: users.map((u) => ({
                ...u,
                is_active: Boolean(u.is_active)
            }))
        });
    } catch (err) {
        console.error('listUsers error:', err);
        return res.status(500).json({ error: 'Failed to load users.' });
    }
}

function toggleUserStatus(req, res) {
    try {
        const userId = parsePositiveInt(req.params.id);
        if (!userId) {
            return res.status(400).json({ error: 'Invalid user ID.' });
        }
        if (userId === req.user.id) {
            return res.status(400).json({ error: 'You cannot deactivate your own admin account.' });
        }

        const db = getDb();
        const target = db.prepare('SELECT id, role, is_active FROM users WHERE id = ?').get(userId);
        if (!target) {
            return res.status(404).json({ error: 'User not found.' });
        }
        if (target.role === 'admin') {
            return res.status(403).json({ error: 'Cannot change status of another administrator.' });
        }

        const nextStatus = typeof req.body.is_active === 'boolean'
            ? (req.body.is_active ? 1 : 0)
            : (target.is_active ? 0 : 1);

        db.prepare('UPDATE users SET is_active = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(
            nextStatus,
            userId
        );

        return res.json({
            message: nextStatus ? 'User activated.' : 'User deactivated.',
            is_active: Boolean(nextStatus)
        });
    } catch (err) {
        console.error('toggleUserStatus error:', err);
        return res.status(500).json({ error: 'Failed to update user status.' });
    }
}

function deleteUser(req, res) {
    try {
        const userId = parsePositiveInt(req.params.id);
        if (!userId) {
            return res.status(400).json({ error: 'Invalid user ID.' });
        }
        if (userId === req.user.id) {
            return res.status(400).json({ error: 'You cannot delete your own account.' });
        }

        const db = getDb();
        const target = db.prepare('SELECT id, role FROM users WHERE id = ?').get(userId);
        if (!target) {
            return res.status(404).json({ error: 'User not found.' });
        }
        if (target.role === 'admin') {
            return res.status(403).json({ error: 'Administrator accounts cannot be deleted here.' });
        }

        db.prepare('DELETE FROM users WHERE id = ?').run(userId);
        return res.json({ message: 'User deleted successfully.' });
    } catch (err) {
        console.error('deleteUser error:', err);
        return res.status(500).json({ error: 'Failed to delete user.' });
    }
}

function listAllJobs(req, res) {
    try {
        const db = getDb();
        const jobs = db
            .prepare(
                `SELECT
                    j.*,
                    c.name AS company_name,
                    u.full_name AS recruiter_name,
                    u.email AS recruiter_email,
                    (SELECT COUNT(*) FROM applications a WHERE a.job_id = j.id) AS applicant_count
                 FROM jobs j
                 JOIN companies c ON j.company_id = c.id
                 JOIN users u ON j.recruiter_id = u.id
                 ORDER BY j.posted_date DESC, j.id DESC`
            )
            .all();

        return res.json({ jobs });
    } catch (err) {
        console.error('listAllJobs error:', err);
        return res.status(500).json({ error: 'Failed to load jobs.' });
    }
}

function removeJob(req, res) {
    try {
        const jobId = parsePositiveInt(req.params.id);
        if (!jobId) {
            return res.status(400).json({ error: 'Invalid job ID.' });
        }

        const db = getDb();
        const result = db.prepare('DELETE FROM jobs WHERE id = ?').run(jobId);
        if (result.changes === 0) {
            return res.status(404).json({ error: 'Job not found.' });
        }

        return res.json({ message: 'Job posting removed by administrator.' });
    } catch (err) {
        console.error('removeJob error:', err);
        return res.status(500).json({ error: 'Failed to remove job posting.' });
    }
}

function listAllApplications(req, res) {
    try {
        const db = getDb();
        const applications = db
            .prepare(
                `SELECT
                    a.id, a.job_id, a.applicant_name, a.applicant_email, a.status, a.applied_at,
                    j.title AS job_title,
                    c.name AS company_name
                 FROM applications a
                 JOIN jobs j ON a.job_id = j.id
                 JOIN companies c ON j.company_id = c.id
                 ORDER BY a.applied_at DESC, a.id DESC`
            )
            .all();

        return res.json({ applications });
    } catch (err) {
        console.error('listAllApplications error:', err);
        return res.status(500).json({ error: 'Failed to monitor applications.' });
    }
}

module.exports = {
    getDashboardStats,
    listUsers,
    toggleUserStatus,
    deleteUser,
    listAllJobs,
    removeJob,
    listAllApplications
};
