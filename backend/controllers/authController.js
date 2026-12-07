const bcrypt = require('bcrypt');
const { getDb } = require('../database');
const { sanitizeText, isValidEmail, isValidUsername } = require('../middleware/validate');

const SALT_ROUNDS = 10;

function formatUserResponse(userRow, companyRow = null) {
    if (!userRow) return null;
    const sanitized = {
        id: userRow.id,
        username: userRow.username,
        full_name: userRow.full_name,
        email: userRow.email,
        role: userRow.role,
        phone: userRow.phone || '',
        location: userRow.location || '',
        headline: userRow.headline || '',
        skills: userRow.skills || '',
        experience: userRow.experience || '',
        bio: userRow.bio || '',
        has_resume: Boolean(userRow.resume_path),
        resume_original_name: userRow.resume_original_name || '',
        is_active: Boolean(userRow.is_active),
        created_at: userRow.created_at
    };
    if (companyRow) {
        sanitized.company = companyRow;
    }
    return sanitized;
}

async function register(req, res) {
    try {
        const username = sanitizeText(req.body.username, 30);
        const full_name = sanitizeText(req.body.full_name || req.body.username, 100);
        const email = sanitizeText(req.body.email, 120).toLowerCase();
        const password = String(req.body.password || '');
        const role = sanitizeText(req.body.role || 'seeker', 20).toLowerCase();
        const company_name = sanitizeText(req.body.company_name, 120);
        const company_location = sanitizeText(req.body.company_location, 120);
        const company_industry = sanitizeText(req.body.company_industry, 80);

        if (!isValidUsername(username)) {
            return res.status(400).json({
                error: 'Username must be 3-30 characters and contain only letters, numbers, dots, underscores, or hyphens.'
            });
        }
        if (!full_name || full_name.length < 2) {
            return res.status(400).json({ error: 'Full name is required (at least 2 characters).' });
        }
        if (!isValidEmail(email)) {
            return res.status(400).json({ error: 'Please provide a valid email address.' });
        }
        if (password.length < 6) {
            return res.status(400).json({ error: 'Password must be at least 6 characters long.' });
        }
        if (!['seeker', 'recruiter'].includes(role)) {
            return res.status(400).json({ error: 'Invalid role selected. Choose Job Seeker or Recruiter.' });
        }
        if (role === 'recruiter' && (!company_name || company_name.length < 2)) {
            return res.status(400).json({ error: 'Company name is required for recruiter registration.' });
        }

        const db = getDb();
        const existing = db
            .prepare('SELECT id, username, email FROM users WHERE LOWER(username) = LOWER(?) OR LOWER(email) = LOWER(?)')
            .get(username, email);

        if (existing) {
            if (existing.username.toLowerCase() === username.toLowerCase()) {
                return res.status(409).json({ error: 'Username is already taken.' });
            }
            return res.status(409).json({ error: 'An account with this email already exists.' });
        }

        const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

        db.exec('BEGIN;');
        let userId;
        try {
            const userRes = db
                .prepare(
                    `INSERT INTO users (username, full_name, email, password_hash, role, location)
                     VALUES (?, ?, ?, ?, ?, ?)`
                )
                .run(username, full_name, email, passwordHash, role, company_location || '');

            userId = Number(userRes.lastInsertRowid);

            if (role === 'recruiter') {
                db.prepare(
                    `INSERT INTO companies (recruiter_id, name, location, industry)
                     VALUES (?, ?, ?, ?)`
                ).run(userId, company_name, company_location || '', company_industry || 'IT & Software');
            }
            db.exec('COMMIT;');
        } catch (txErr) {
            db.exec('ROLLBACK;');
            throw txErr;
        }

        const createdUser = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
        const company = role === 'recruiter'
            ? db.prepare('SELECT * FROM companies WHERE recruiter_id = ?').get(userId)
            : null;

        req.session.regenerate((err) => {
            if (err) {
                return res.status(500).json({ error: 'Session initialization failed.' });
            }
            req.session.userId = userId;
            req.session.role = role;
            return res.status(201).json({
                message: 'Registration successful.',
                user: formatUserResponse(createdUser, company)
            });
        });
    } catch (err) {
        console.error('Register error:', err);
        return res.status(500).json({ error: 'Registration failed. Please try again.' });
    }
}

async function login(req, res) {
    try {
        const identifier = sanitizeText(req.body.identifier || req.body.username || req.body.email, 120);
        const password = String(req.body.password || '');

        if (!identifier || !password) {
            return res.status(400).json({ error: 'Username/email and password are required.' });
        }

        const db = getDb();
        const user = db
            .prepare('SELECT * FROM users WHERE LOWER(username) = LOWER(?) OR LOWER(email) = LOWER(?)')
            .get(identifier, identifier);

        if (!user) {
            return res.status(401).json({ error: 'Invalid credentials.' });
        }
        if (!user.is_active) {
            return res.status(403).json({ error: 'Your account has been deactivated. Contact an administrator.' });
        }

        const matches = await bcrypt.compare(password, user.password_hash);
        if (!matches) {
            return res.status(401).json({ error: 'Invalid credentials.' });
        }

        const company = user.role === 'recruiter'
            ? db.prepare('SELECT * FROM companies WHERE recruiter_id = ?').get(user.id)
            : null;

        req.session.regenerate((err) => {
            if (err) {
                return res.status(500).json({ error: 'Failed to create login session.' });
            }
            req.session.userId = user.id;
            req.session.role = user.role;
            return res.json({
                message: 'Login successful.',
                user: formatUserResponse(user, company)
            });
        });
    } catch (err) {
        console.error('Login error:', err);
        return res.status(500).json({ error: 'Login failed. Please try again.' });
    }
}

function logout(req, res) {
    if (!req.session) {
        return res.json({ message: 'Logged out.' });
    }
    req.session.destroy((err) => {
        if (err) {
            return res.status(500).json({ error: 'Failed to log out.' });
        }
        res.clearCookie('connect.sid');
        return res.json({ message: 'Logged out successfully.' });
    });
}

function getMe(req, res) {
    if (!req.session || !req.session.userId) {
        return res.json({ authenticated: false, user: null });
    }

    const db = getDb();
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.session.userId);

    if (!user || !user.is_active) {
        req.session.destroy(() => {});
        return res.json({ authenticated: false, user: null });
    }

    const company = user.role === 'recruiter'
        ? db.prepare('SELECT * FROM companies WHERE recruiter_id = ?').get(user.id)
        : null;

    let stats = {};
    if (user.role === 'seeker') {
        const savedCount = db.prepare('SELECT COUNT(*) AS count FROM saved_jobs WHERE user_id = ?').get(user.id).count;
        const appliedCount = db.prepare('SELECT COUNT(*) AS count FROM applications WHERE seeker_id = ?').get(user.id).count;
        const shortlistedCount = db
            .prepare("SELECT COUNT(*) AS count FROM applications WHERE seeker_id = ? AND status IN ('Shortlisted', 'Accepted')")
            .get(user.id).count;
        stats = { savedCount, appliedCount, shortlistedCount };
    } else if (user.role === 'recruiter') {
        const jobCount = db.prepare('SELECT COUNT(*) AS count FROM jobs WHERE recruiter_id = ?').get(user.id).count;
        const applicantCount = db
            .prepare(
                `SELECT COUNT(*) AS count
                 FROM applications a
                 JOIN jobs j ON a.job_id = j.id
                 WHERE j.recruiter_id = ?`
            )
            .get(user.id).count;
        stats = { jobCount, applicantCount };
    }

    return res.json({
        authenticated: true,
        user: formatUserResponse(user, company),
        stats
    });
}

module.exports = {
    register,
    login,
    logout,
    getMe,
    formatUserResponse
};
