const fs = require('fs');
const path = require('path');
const bcrypt = require('bcrypt');
const { getDb, resolveUploadDir } = require('../database');
const { sanitizeText, isValidEmail } = require('../middleware/validate');
const { formatUserResponse } = require('./authController');

const SALT_ROUNDS = 10;

function cleanupUploadedFile(file) {
    if (file && file.path && fs.existsSync(file.path)) {
        try {
            fs.unlinkSync(file.path);
        } catch (_) {
            // ignore cleanup errors
        }
    }
}

function getProfile(req, res) {
    const db = getDb();
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    const company = user.role === 'recruiter'
        ? db.prepare('SELECT * FROM companies WHERE recruiter_id = ?').get(user.id)
        : null;
    return res.json({ user: formatUserResponse(user, company) });
}

function updateProfile(req, res) {
    try {
        const db = getDb();
        const full_name = sanitizeText(req.body.full_name, 100);
        const email = sanitizeText(req.body.email, 120).toLowerCase();
        const phone = sanitizeText(req.body.phone, 30);
        const location = sanitizeText(req.body.location, 120);
        const headline = sanitizeText(req.body.headline, 160);
        const skills = sanitizeText(req.body.skills, 400);
        const experience = sanitizeText(req.body.experience, 80);
        const bio = sanitizeText(req.body.bio, 1500);

        if (!full_name || full_name.length < 2) {
            cleanupUploadedFile(req.file);
            return res.status(400).json({ error: 'Full name must be at least 2 characters.' });
        }
        if (!isValidEmail(email)) {
            cleanupUploadedFile(req.file);
            return res.status(400).json({ error: 'Please provide a valid email address.' });
        }

        const emailOwner = db
            .prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(?) AND id != ?')
            .get(email, req.user.id);
        if (emailOwner) {
            cleanupUploadedFile(req.file);
            return res.status(409).json({ error: 'Another account already uses this email address.' });
        }

        const current = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
        let resumePath = current.resume_path || '';
        let resumeOriginalName = current.resume_original_name || '';

        if (req.file) {
            resumePath = req.file.filename;
            resumeOriginalName = sanitizeText(req.file.originalname, 200);
        }

        db.prepare(
            `UPDATE users
             SET full_name = ?, email = ?, phone = ?, location = ?, headline = ?,
                 skills = ?, experience = ?, bio = ?, resume_path = ?, resume_original_name = ?,
                 updated_at = CURRENT_TIMESTAMP
             WHERE id = ?`
        ).run(
            full_name,
            email,
            phone,
            location,
            headline,
            skills,
            experience,
            bio,
            resumePath,
            resumeOriginalName,
            req.user.id
        );

        const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
        const company = updated.role === 'recruiter'
            ? db.prepare('SELECT * FROM companies WHERE recruiter_id = ?').get(updated.id)
            : null;

        return res.json({
            message: 'Profile updated successfully.',
            user: formatUserResponse(updated, company)
        });
    } catch (err) {
        cleanupUploadedFile(req.file);
        console.error('updateProfile error:', err);
        return res.status(500).json({ error: 'Failed to update profile.' });
    }
}

async function changePassword(req, res) {
    try {
        const currentPassword = String(req.body.current_password || '');
        const newPassword = String(req.body.new_password || '');

        if (!currentPassword || !newPassword) {
            return res.status(400).json({ error: 'Current password and new password are required.' });
        }
        if (newPassword.length < 6) {
            return res.status(400).json({ error: 'New password must be at least 6 characters.' });
        }

        const db = getDb();
        const user = db.prepare('SELECT id, password_hash FROM users WHERE id = ?').get(req.user.id);
        const ok = await bcrypt.compare(currentPassword, user.password_hash);
        if (!ok) {
            return res.status(400).json({ error: 'Current password is incorrect.' });
        }

        const newHash = await bcrypt.hash(newPassword, SALT_ROUNDS);
        db.prepare('UPDATE users SET password_hash = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(
            newHash,
            req.user.id
        );

        return res.json({ message: 'Password updated successfully.' });
    } catch (err) {
        console.error('changePassword error:', err);
        return res.status(500).json({ error: 'Failed to change password.' });
    }
}

function downloadProfileResume(req, res) {
    try {
        const db = getDb();
        const user = db
            .prepare('SELECT resume_path, resume_original_name FROM users WHERE id = ?')
            .get(req.user.id);

        if (!user || !user.resume_path) {
            return res.status(404).json({ error: 'No profile resume uploaded.' });
        }

        const safeFile = path.basename(user.resume_path);
        const fullPath = path.join(resolveUploadDir(), safeFile);
        if (!fs.existsSync(fullPath)) {
            return res.status(404).json({ error: 'Resume file missing on server.' });
        }

        return res.download(fullPath, user.resume_original_name || safeFile);
    } catch (err) {
        console.error('downloadProfileResume error:', err);
        return res.status(500).json({ error: 'Failed to download resume.' });
    }
}

module.exports = {
    getProfile,
    updateProfile,
    changePassword,
    downloadProfileResume
};
