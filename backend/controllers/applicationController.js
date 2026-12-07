const fs = require('fs');
const path = require('path');
const { getDb } = require('../database');
const { UPLOAD_DIR } = require('../middleware/upload');
const { sanitizeText, isValidEmail, isValidUrl, parsePositiveInt } = require('../middleware/validate');

const VALID_STATUSES = new Set(['Pending', 'Shortlisted', 'Rejected', 'Accepted']);

function cleanupUploadedFile(file) {
    if (file && file.path && fs.existsSync(file.path)) {
        try {
            fs.unlinkSync(file.path);
        } catch (_) {
            // ignore cleanup errors
        }
    }
}

function applyForJob(req, res) {
    try {
        const jobId = parsePositiveInt(req.body.job_id);
        const applicantName = sanitizeText(req.body.applicant_name || req.user.full_name, 100);
        const applicantEmail = sanitizeText(req.body.applicant_email || req.user.email, 120).toLowerCase();
        const applicantPhone = sanitizeText(req.body.applicant_phone || req.user.phone || '', 30);
        const coverLetter = sanitizeText(req.body.cover_letter || '', 3000);
        const experienceYears = sanitizeText(req.body.experience_years || req.user.experience || '', 50);
        const portfolioUrl = sanitizeText(req.body.portfolio_url || '', 300);
        const useProfileResume = req.body.use_profile_resume === 'true' || req.body.use_profile_resume === true;

        if (!jobId) {
            cleanupUploadedFile(req.file);
            return res.status(400).json({ error: 'Valid job ID is required.' });
        }
        if (!applicantName || applicantName.length < 2) {
            cleanupUploadedFile(req.file);
            return res.status(400).json({ error: 'Applicant full name is required.' });
        }
        if (!isValidEmail(applicantEmail)) {
            cleanupUploadedFile(req.file);
            return res.status(400).json({ error: 'Valid email address is required.' });
        }
        if (portfolioUrl && !isValidUrl(portfolioUrl)) {
            cleanupUploadedFile(req.file);
            return res.status(400).json({ error: 'Portfolio URL must start with http:// or https://.' });
        }

        const db = getDb();
        const job = db.prepare('SELECT id, title, status FROM jobs WHERE id = ?').get(jobId);
        if (!job) {
            cleanupUploadedFile(req.file);
            return res.status(404).json({ error: 'Job posting not found.' });
        }
        if (job.status !== 'Open') {
            cleanupUploadedFile(req.file);
            return res.status(400).json({ error: 'This job posting is closed and no longer accepting applications.' });
        }

        const duplicate = db
            .prepare('SELECT id FROM applications WHERE job_id = ? AND seeker_id = ?')
            .get(jobId, req.user.id);

        if (duplicate) {
            cleanupUploadedFile(req.file);
            return res.status(409).json({ error: 'You have already applied for this job.' });
        }

        let resumeFilename = '';
        let resumeOriginalName = '';

        if (req.file) {
            resumeFilename = req.file.filename;
            resumeOriginalName = sanitizeText(req.file.originalname, 200);
        } else if (useProfileResume && req.user.resume_path) {
            const profileResumeFile = path.join(UPLOAD_DIR, path.basename(req.user.resume_path));
            if (fs.existsSync(profileResumeFile)) {
                resumeFilename = path.basename(req.user.resume_path);
                resumeOriginalName = req.user.resume_original_name || resumeFilename;
            }
        }

        if (!resumeFilename) {
            return res.status(400).json({ error: 'Please upload your resume (PDF, DOC, or DOCX).' });
        }

        const result = db
            .prepare(
                `INSERT INTO applications (
                    job_id, seeker_id, applicant_name, applicant_email, applicant_phone,
                    cover_letter, experience_years, portfolio_url, resume_path, resume_original_name, status
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending')`
            )
            .run(
                jobId,
                req.user.id,
                applicantName,
                applicantEmail,
                applicantPhone,
                coverLetter,
                experienceYears,
                portfolioUrl,
                resumeFilename,
                resumeOriginalName
            );

        const application = db
            .prepare(
                `SELECT a.*, j.title AS job_title, c.name AS company_name
                 FROM applications a
                 JOIN jobs j ON a.job_id = j.id
                 JOIN companies c ON j.company_id = c.id
                 WHERE a.id = ?`
            )
            .get(result.lastInsertRowid);

        return res.status(201).json({
            message: `Application submitted for ${job.title}.`,
            application
        });
    } catch (err) {
        cleanupUploadedFile(req.file);
        console.error('applyForJob error:', err);
        return res.status(500).json({ error: 'Failed to submit application.' });
    }
}

function getMyApplications(req, res) {
    try {
        const db = getDb();
        const applications = db
            .prepare(
                `SELECT
                    a.id, a.job_id, a.applicant_name, a.applicant_email, a.applicant_phone,
                    a.cover_letter, a.experience_years, a.portfolio_url,
                    a.resume_original_name, a.status, a.recruiter_notes, a.applied_at, a.updated_at,
                    j.title AS job_title, j.location AS job_location, j.salary_display, j.employment_type,
                    c.name AS company_name
                 FROM applications a
                 JOIN jobs j ON a.job_id = j.id
                 JOIN companies c ON j.company_id = c.id
                 WHERE a.seeker_id = ?
                 ORDER BY a.applied_at DESC, a.id DESC`
            )
            .all(req.user.id);

        return res.json({ applications });
    } catch (err) {
        console.error('getMyApplications error:', err);
        return res.status(500).json({ error: 'Failed to load your applications.' });
    }
}

function getRecruiterApplications(req, res) {
    try {
        const db = getDb();
        const jobId = parsePositiveInt(req.query.job_id);
        const status = sanitizeText(req.query.status || '', 30);

        const clauses = ['j.recruiter_id = ?'];
        const params = [req.user.id];

        if (jobId) {
            clauses.push('a.job_id = ?');
            params.push(jobId);
        }
        if (status && status !== 'All' && VALID_STATUSES.has(status)) {
            clauses.push('a.status = ?');
            params.push(status);
        }

        const applications = db
            .prepare(
                `SELECT
                    a.id, a.job_id, a.seeker_id, a.applicant_name, a.applicant_email, a.applicant_phone,
                    a.cover_letter, a.experience_years, a.portfolio_url,
                    a.resume_original_name, a.status, a.recruiter_notes, a.applied_at, a.updated_at,
                    j.title AS job_title, j.location AS job_location,
                    u.headline AS candidate_headline, u.skills AS candidate_skills, u.location AS candidate_location
                 FROM applications a
                 JOIN jobs j ON a.job_id = j.id
                 JOIN users u ON a.seeker_id = u.id
                 WHERE ${clauses.join(' AND ')}
                 ORDER BY a.applied_at DESC, a.id DESC`
            )
            .all(...params);

        return res.json({ applications });
    } catch (err) {
        console.error('getRecruiterApplications error:', err);
        return res.status(500).json({ error: 'Failed to load candidate applications.' });
    }
}

function updateApplicationStatus(req, res) {
    try {
        const applicationId = parsePositiveInt(req.params.id);
        const status = sanitizeText(req.body.status, 30);
        const recruiterNotes = sanitizeText(req.body.recruiter_notes || '', 1000);

        if (!applicationId) {
            return res.status(400).json({ error: 'Invalid application ID.' });
        }
        if (!VALID_STATUSES.has(status)) {
            return res.status(400).json({ error: 'Status must be Pending, Shortlisted, Rejected, or Accepted.' });
        }

        const db = getDb();
        const appRow = db
            .prepare(
                `SELECT a.*, j.recruiter_id
                 FROM applications a
                 JOIN jobs j ON a.job_id = j.id
                 WHERE a.id = ?`
            )
            .get(applicationId);

        if (!appRow) {
            return res.status(404).json({ error: 'Application not found.' });
        }
        if (req.user.role !== 'admin' && appRow.recruiter_id !== req.user.id) {
            return res.status(403).json({ error: 'You can only update applicants for your own jobs.' });
        }

        db.prepare(
            `UPDATE applications
             SET status = ?, recruiter_notes = ?, updated_at = CURRENT_TIMESTAMP
             WHERE id = ?`
        ).run(status, recruiterNotes, applicationId);

        const updated = db
            .prepare('SELECT id, job_id, seeker_id, status, recruiter_notes, updated_at FROM applications WHERE id = ?')
            .get(applicationId);

        return res.json({
            message: `Application status updated to ${status}.`,
            application: updated
        });
    } catch (err) {
        console.error('updateApplicationStatus error:', err);
        return res.status(500).json({ error: 'Failed to update application status.' });
    }
}

function downloadResume(req, res) {
    try {
        const applicationId = parsePositiveInt(req.params.id);
        if (!applicationId) {
            return res.status(400).json({ error: 'Invalid application ID.' });
        }

        const db = getDb();
        const appRow = db
            .prepare(
                `SELECT a.seeker_id, a.resume_path, a.resume_original_name, j.recruiter_id
                 FROM applications a
                 JOIN jobs j ON a.job_id = j.id
                 WHERE a.id = ?`
            )
            .get(applicationId);

        if (!appRow) {
            return res.status(404).json({ error: 'Application not found.' });
        }

        const isAllowed =
            req.user.role === 'admin' ||
            appRow.seeker_id === req.user.id ||
            appRow.recruiter_id === req.user.id;

        if (!isAllowed) {
            return res.status(403).json({ error: 'You do not have permission to access this resume.' });
        }

        const safeFile = path.basename(appRow.resume_path);
        const fullPath = path.join(UPLOAD_DIR, safeFile);
        if (!fs.existsSync(fullPath)) {
            return res.status(404).json({ error: 'Resume file not found on server.' });
        }

        return res.download(fullPath, appRow.resume_original_name || safeFile);
    } catch (err) {
        console.error('downloadResume error:', err);
        return res.status(500).json({ error: 'Failed to download resume.' });
    }
}

module.exports = {
    applyForJob,
    getMyApplications,
    getRecruiterApplications,
    updateApplicationStatus,
    downloadResume
};
