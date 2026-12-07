const { getDb } = require('../database');
const { sanitizeText, parsePositiveInt } = require('../middleware/validate');

const VALID_EMPLOYMENT_TYPES = new Set(['Full-time', 'Part-time', 'Internship', 'Contract', 'Remote']);
const VALID_EXPERIENCE_LEVELS = new Set(['Entry Level', 'Mid Level', 'Senior Level', 'Lead']);
const VALID_JOB_STATUSES = new Set(['Open', 'Closed']);

function listJobs(req, res) {
    try {
        const db = getDb();
        const q = sanitizeText(req.query.q || req.query.title || '', 120);
        const company = sanitizeText(req.query.company || '', 120);
        const location = sanitizeText(req.query.location || '', 120);
        const category = sanitizeText(req.query.category || '', 80);
        const employmentType = sanitizeText(req.query.employment_type || '', 40);
        const experienceLevel = sanitizeText(req.query.experience_level || '', 40);
        const minSalary = parsePositiveInt(req.query.min_salary, 0);
        const featured = req.query.featured === '1' || req.query.featured === 'true';
        const sort = sanitizeText(req.query.sort || 'newest', 20);
        const includeClosed = req.query.include_closed === '1';

        const whereClauses = [];
        const params = [];

        if (!includeClosed) {
            whereClauses.push("j.status = 'Open'");
        }
        if (q) {
            whereClauses.push('(LOWER(j.title) LIKE LOWER(?) OR LOWER(j.required_skills) LIKE LOWER(?) OR LOWER(j.description) LIKE LOWER(?))');
            const likeQ = `%${q}%`;
            params.push(likeQ, likeQ, likeQ);
        }
        if (company) {
            whereClauses.push('LOWER(c.name) LIKE LOWER(?)');
            params.push(`%${company}%`);
        }
        if (location) {
            whereClauses.push('LOWER(j.location) LIKE LOWER(?)');
            params.push(`%${location}%`);
        }
        if (category && category !== 'All') {
            whereClauses.push('LOWER(j.category) = LOWER(?)');
            params.push(category);
        }
        if (employmentType && employmentType !== 'All') {
            whereClauses.push('j.employment_type = ?');
            params.push(employmentType);
        }
        if (experienceLevel && experienceLevel !== 'All') {
            whereClauses.push('j.experience_level = ?');
            params.push(experienceLevel);
        }
        if (minSalary > 0) {
            whereClauses.push('j.salary_max >= ?');
            params.push(minSalary);
        }
        if (featured) {
            whereClauses.push('j.is_featured = 1');
        }

        const whereSql = whereClauses.length ? `WHERE ${whereClauses.join(' AND ')}` : '';

        let orderSql = 'ORDER BY j.posted_date DESC, j.id DESC';
        if (sort === 'salary_high') {
            orderSql = 'ORDER BY j.salary_max DESC, j.salary_min DESC, j.id DESC';
        } else if (sort === 'salary_low') {
            orderSql = 'ORDER BY j.salary_min ASC, j.salary_max ASC, j.id DESC';
        }

        const rows = db
            .prepare(
                `SELECT
                    j.*,
                    c.name AS company_name,
                    c.logo_url AS company_logo,
                    c.industry AS company_industry,
                    c.location AS company_location,
                    c.website AS company_website,
                    u.full_name AS recruiter_name
                 FROM jobs j
                 JOIN companies c ON j.company_id = c.id
                 JOIN users u ON j.recruiter_id = u.id
                 ${whereSql}
                 ${orderSql}`
            )
            .all(...params);

        let savedSet = new Set();
        let appliedMap = new Map();

        if (req.user && req.user.role === 'seeker') {
            const savedRows = db
                .prepare('SELECT job_id FROM saved_jobs WHERE user_id = ?')
                .all(req.user.id);
            savedSet = new Set(savedRows.map((r) => r.job_id));

            const appRows = db
                .prepare('SELECT job_id, status FROM applications WHERE seeker_id = ?')
                .all(req.user.id);
            for (const app of appRows) {
                appliedMap.set(app.job_id, app.status);
            }
        }

        const jobs = rows.map((job) => ({
            ...job,
            is_saved: savedSet.has(job.id),
            has_applied: appliedMap.has(job.id),
            application_status: appliedMap.get(job.id) || null
        }));

        const categories = db
            .prepare("SELECT DISTINCT category FROM jobs WHERE status = 'Open' ORDER BY category ASC")
            .all()
            .map((r) => r.category);

        return res.json({
            jobs,
            total: jobs.length,
            categories
        });
    } catch (err) {
        console.error('listJobs error:', err);
        return res.status(500).json({ error: 'Failed to load job listings.' });
    }
}

function getPublicStats(req, res) {
    try {
        const db = getDb();
        const openJobs = db.prepare("SELECT COUNT(*) AS count FROM jobs WHERE status = 'Open'").get().count;
        const totalCompanies = db.prepare('SELECT COUNT(*) AS count FROM companies').get().count;
        const totalSeekers = db.prepare("SELECT COUNT(*) AS count FROM users WHERE role = 'seeker' AND is_active = 1").get().count;
        const totalApplications = db.prepare('SELECT COUNT(*) AS count FROM applications').get().count;

        const categories = db
            .prepare(
                `SELECT category, COUNT(*) AS job_count
                 FROM jobs
                 WHERE status = 'Open'
                 GROUP BY category
                 ORDER BY job_count DESC`
            )
            .all();

        const topCompanies = db
            .prepare(
                `SELECT c.id, c.name, c.logo_url, c.industry, c.location, c.size,
                        COUNT(j.id) AS open_jobs_count
                 FROM companies c
                 LEFT JOIN jobs j ON j.company_id = c.id AND j.status = 'Open'
                 GROUP BY c.id
                 ORDER BY open_jobs_count DESC, c.id ASC
                 LIMIT 6`
            )
            .all();

        return res.json({
            stats: {
                openJobs,
                totalCompanies,
                totalSeekers,
                totalApplications
            },
            categories,
            topCompanies
        });
    } catch (err) {
        console.error('getPublicStats error:', err);
        return res.status(500).json({ error: 'Failed to load portal statistics.' });
    }
}

function getJobById(req, res) {
    try {
        const jobId = parsePositiveInt(req.params.id);
        if (!jobId) {
            return res.status(400).json({ error: 'Invalid job ID.' });
        }

        const db = getDb();
        const job = db
            .prepare(
                `SELECT
                    j.*,
                    c.name AS company_name,
                    c.logo_url AS company_logo,
                    c.industry AS company_industry,
                    c.location AS company_location,
                    c.website AS company_website,
                    c.size AS company_size,
                    c.description AS company_description,
                    u.full_name AS recruiter_name
                 FROM jobs j
                 JOIN companies c ON j.company_id = c.id
                 JOIN users u ON j.recruiter_id = u.id
                 WHERE j.id = ?`
            )
            .get(jobId);

        if (!job) {
            return res.status(404).json({ error: 'Job not found.' });
        }

        let isSaved = false;
        let hasApplied = false;
        let applicationStatus = null;

        if (req.user && req.user.role === 'seeker') {
            isSaved = Boolean(
                db.prepare('SELECT id FROM saved_jobs WHERE user_id = ? AND job_id = ?').get(req.user.id, jobId)
            );
            const app = db
                .prepare('SELECT status FROM applications WHERE seeker_id = ? AND job_id = ?')
                .get(req.user.id, jobId);
            if (app) {
                hasApplied = true;
                applicationStatus = app.status;
            }
        }

        return res.json({
            job: {
                ...job,
                is_saved: isSaved,
                has_applied: hasApplied,
                application_status: applicationStatus
            }
        });
    } catch (err) {
        console.error('getJobById error:', err);
        return res.status(500).json({ error: 'Failed to load job details.' });
    }
}

function getRecruiterJobs(req, res) {
    try {
        const db = getDb();
        const jobs = db
            .prepare(
                `SELECT
                    j.*,
                    c.name AS company_name,
                    (SELECT COUNT(*) FROM applications a WHERE a.job_id = j.id) AS applicant_count,
                    (SELECT COUNT(*) FROM applications a WHERE a.job_id = j.id AND a.status = 'Shortlisted') AS shortlisted_count,
                    (SELECT COUNT(*) FROM applications a WHERE a.job_id = j.id AND a.status = 'Accepted') AS accepted_count
                 FROM jobs j
                 JOIN companies c ON j.company_id = c.id
                 WHERE j.recruiter_id = ?
                 ORDER BY j.posted_date DESC, j.id DESC`
            )
            .all(req.user.id);

        return res.json({ jobs });
    } catch (err) {
        console.error('getRecruiterJobs error:', err);
        return res.status(500).json({ error: 'Failed to load your job postings.' });
    }
}

function validateJobPayload(body) {
    const title = sanitizeText(body.title, 150);
    const description = sanitizeText(body.description, 4000);
    const required_skills = sanitizeText(body.required_skills, 500);
    const category = sanitizeText(body.category, 80);
    const location = sanitizeText(body.location, 120);
    const salary_min = parsePositiveInt(body.salary_min, 0);
    const salary_max = parsePositiveInt(body.salary_max, salary_min);
    let salary_display = sanitizeText(body.salary_display, 80);
    const employment_type = sanitizeText(body.employment_type, 40);
    const experience_level = sanitizeText(body.experience_level, 40);
    const qualifications = sanitizeText(body.qualifications, 1000);
    const deadline = sanitizeText(body.deadline, 30);
    const is_featured = body.is_featured ? 1 : 0;
    const status = sanitizeText(body.status || 'Open', 20);

    if (!title || title.length < 3) return { error: 'Job title is required (min 3 characters).' };
    if (!description || description.length < 20) return { error: 'Job description must be at least 20 characters.' };
    if (!required_skills) return { error: 'Required skills are required.' };
    if (!category) return { error: 'Job category is required.' };
    if (!location) return { error: 'Location is required.' };
    if (!VALID_EMPLOYMENT_TYPES.has(employment_type)) {
        return { error: 'Invalid employment type.' };
    }
    if (!VALID_EXPERIENCE_LEVELS.has(experience_level)) {
        return { error: 'Invalid experience level.' };
    }
    if (!qualifications) return { error: 'Required qualifications are required.' };
    if (!deadline) return { error: 'Application deadline is required.' };
    if (!VALID_JOB_STATUSES.has(status)) return { error: 'Invalid job status.' };

    const safeMin = salary_min || 0;
    const safeMax = Math.max(safeMin, salary_max || safeMin);
    if (!salary_display) {
        salary_display = safeMin === safeMax ? `${safeMin} LPA` : `${safeMin} - ${safeMax} LPA`;
    }

    return {
        data: {
            title,
            description,
            required_skills,
            category,
            location,
            salary_min: safeMin,
            salary_max: safeMax,
            salary_display,
            employment_type,
            experience_level,
            qualifications,
            deadline,
            is_featured,
            status
        }
    };
}

function createJob(req, res) {
    try {
        const validation = validateJobPayload(req.body);
        if (validation.error) {
            return res.status(400).json({ error: validation.error });
        }

        const db = getDb();
        let company = db.prepare('SELECT * FROM companies WHERE recruiter_id = ?').get(req.user.id);
        if (!company) {
            const compName = sanitizeText(req.body.company_name || `${req.user.full_name} Company`, 120);
            const compRes = db
                .prepare('INSERT INTO companies (recruiter_id, name, location) VALUES (?, ?, ?)')
                .run(req.user.id, compName, validation.data.location);
            company = db.prepare('SELECT * FROM companies WHERE id = ?').get(compRes.lastInsertRowid);
        }

        const d = validation.data;
        const result = db
            .prepare(
                `INSERT INTO jobs (
                    recruiter_id, company_id, title, description, required_skills, category,
                    location, salary_min, salary_max, salary_display, employment_type,
                    experience_level, qualifications, deadline, is_featured, status
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
            )
            .run(
                req.user.id,
                company.id,
                d.title,
                d.description,
                d.required_skills,
                d.category,
                d.location,
                d.salary_min,
                d.salary_max,
                d.salary_display,
                d.employment_type,
                d.experience_level,
                d.qualifications,
                d.deadline,
                d.is_featured,
                d.status
            );

        const created = db
            .prepare(
                `SELECT j.*, c.name AS company_name
                 FROM jobs j
                 JOIN companies c ON j.company_id = c.id
                 WHERE j.id = ?`
            )
            .get(result.lastInsertRowid);

        return res.status(201).json({
            message: 'Job posted successfully.',
            job: created
        });
    } catch (err) {
        console.error('createJob error:', err);
        return res.status(500).json({ error: 'Failed to post job.' });
    }
}

function updateJob(req, res) {
    try {
        const jobId = parsePositiveInt(req.params.id);
        if (!jobId) {
            return res.status(400).json({ error: 'Invalid job ID.' });
        }

        const db = getDb();
        const existing = db.prepare('SELECT * FROM jobs WHERE id = ?').get(jobId);
        if (!existing) {
            return res.status(404).json({ error: 'Job not found.' });
        }
        if (req.user.role !== 'admin' && existing.recruiter_id !== req.user.id) {
            return res.status(403).json({ error: 'You can only edit your own job postings.' });
        }

        const validation = validateJobPayload({ ...existing, ...req.body });
        if (validation.error) {
            return res.status(400).json({ error: validation.error });
        }

        const d = validation.data;
        db.prepare(
            `UPDATE jobs SET
                title = ?, description = ?, required_skills = ?, category = ?,
                location = ?, salary_min = ?, salary_max = ?, salary_display = ?,
                employment_type = ?, experience_level = ?, qualifications = ?,
                deadline = ?, is_featured = ?, status = ?, updated_at = CURRENT_TIMESTAMP
             WHERE id = ?`
        ).run(
            d.title,
            d.description,
            d.required_skills,
            d.category,
            d.location,
            d.salary_min,
            d.salary_max,
            d.salary_display,
            d.employment_type,
            d.experience_level,
            d.qualifications,
            d.deadline,
            d.is_featured,
            d.status,
            jobId
        );

        const updated = db
            .prepare(
                `SELECT j.*, c.name AS company_name
                 FROM jobs j
                 JOIN companies c ON j.company_id = c.id
                 WHERE j.id = ?`
            )
            .get(jobId);

        return res.json({
            message: 'Job updated successfully.',
            job: updated
        });
    } catch (err) {
        console.error('updateJob error:', err);
        return res.status(500).json({ error: 'Failed to update job.' });
    }
}

function deleteJob(req, res) {
    try {
        const jobId = parsePositiveInt(req.params.id);
        if (!jobId) {
            return res.status(400).json({ error: 'Invalid job ID.' });
        }

        const db = getDb();
        const existing = db.prepare('SELECT * FROM jobs WHERE id = ?').get(jobId);
        if (!existing) {
            return res.status(404).json({ error: 'Job not found.' });
        }
        if (req.user.role !== 'admin' && existing.recruiter_id !== req.user.id) {
            return res.status(403).json({ error: 'You can only delete your own job postings.' });
        }

        db.prepare('DELETE FROM jobs WHERE id = ?').run(jobId);
        return res.json({ message: 'Job deleted successfully.' });
    } catch (err) {
        console.error('deleteJob error:', err);
        return res.status(500).json({ error: 'Failed to delete job.' });
    }
}

module.exports = {
    listJobs,
    getPublicStats,
    getJobById,
    getRecruiterJobs,
    createJob,
    updateJob,
    deleteJob
};
