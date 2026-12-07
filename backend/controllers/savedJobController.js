const { getDb } = require('../database');
const { parsePositiveInt } = require('../middleware/validate');

function getSavedJobs(req, res) {
    try {
        const db = getDb();
        const jobs = db
            .prepare(
                `SELECT
                    j.*,
                    c.name AS company_name,
                    c.logo_url AS company_logo,
                    c.industry AS company_industry,
                    s.saved_at,
                    EXISTS(SELECT 1 FROM applications a WHERE a.job_id = j.id AND a.seeker_id = ?) AS has_applied,
                    (SELECT status FROM applications a WHERE a.job_id = j.id AND a.seeker_id = ?) AS application_status
                 FROM saved_jobs s
                 JOIN jobs j ON s.job_id = j.id
                 JOIN companies c ON j.company_id = c.id
                 WHERE s.user_id = ?
                 ORDER BY s.saved_at DESC, s.id DESC`
            )
            .all(req.user.id, req.user.id, req.user.id);

        return res.json({
            jobs: jobs.map((j) => ({
                ...j,
                is_saved: true,
                has_applied: Boolean(j.has_applied)
            }))
        });
    } catch (err) {
        console.error('getSavedJobs error:', err);
        return res.status(500).json({ error: 'Failed to load saved jobs.' });
    }
}

function saveJob(req, res) {
    try {
        const jobId = parsePositiveInt(req.params.jobId);
        if (!jobId) {
            return res.status(400).json({ error: 'Invalid job ID.' });
        }

        const db = getDb();
        const job = db.prepare('SELECT id, title FROM jobs WHERE id = ?').get(jobId);
        if (!job) {
            return res.status(404).json({ error: 'Job not found.' });
        }

        const existing = db
            .prepare('SELECT id FROM saved_jobs WHERE user_id = ? AND job_id = ?')
            .get(req.user.id, jobId);

        if (existing) {
            return res.status(200).json({ message: 'Job is already in your saved list.', saved: true });
        }

        db.prepare('INSERT INTO saved_jobs (user_id, job_id) VALUES (?, ?)').run(req.user.id, jobId);
        return res.status(201).json({ message: `Saved "${job.title}".`, saved: true });
    } catch (err) {
        console.error('saveJob error:', err);
        return res.status(500).json({ error: 'Failed to save job.' });
    }
}

function unsaveJob(req, res) {
    try {
        const jobId = parsePositiveInt(req.params.jobId);
        if (!jobId) {
            return res.status(400).json({ error: 'Invalid job ID.' });
        }

        const db = getDb();
        const result = db
            .prepare('DELETE FROM saved_jobs WHERE user_id = ? AND job_id = ?')
            .run(req.user.id, jobId);

        if (result.changes === 0) {
            return res.status(404).json({ error: 'Saved job record not found.' });
        }

        return res.json({ message: 'Removed from saved jobs.', saved: false });
    } catch (err) {
        console.error('unsaveJob error:', err);
        return res.status(500).json({ error: 'Failed to remove saved job.' });
    }
}

module.exports = {
    getSavedJobs,
    saveJob,
    unsaveJob
};
