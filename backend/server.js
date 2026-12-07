require('dotenv').config();
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const session = require('express-session');
const multer = require('multer');

const { getDb, closeDb, SQLiteSessionStore } = require('./database');
const { seedDatabase } = require('./initDb');
const { protectPage } = require('./middleware/auth');

const authRoutes = require('./routes/authRoutes');
const jobRoutes = require('./routes/jobRoutes');
const applicationRoutes = require('./routes/applicationRoutes');
const savedJobRoutes = require('./routes/savedJobRoutes');
const companyRoutes = require('./routes/companyRoutes');
const userRoutes = require('./routes/userRoutes');
const adminRoutes = require('./routes/adminRoutes');

const FRONTEND_DIR = path.resolve(__dirname, '..', 'frontend');

function createApp() {
    const app = express();
    const db = getDb();

    const sessionSecret = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

    app.use(express.json({ limit: '1mb' }));
    app.use(express.urlencoded({ extended: true, limit: '1mb' }));

    app.use(
        session({
            secret: sessionSecret,
            resave: false,
            saveUninitialized: false,
            store: new SQLiteSessionStore(db),
            cookie: {
                httpOnly: true,
                sameSite: 'lax',
                secure: process.env.NODE_ENV === 'production',
                maxAge: 24 * 60 * 60 * 1000
            }
        })
    );

    // Protect role-specific HTML pages before serving static frontend assets
    app.get('/user.html', protectPage('seeker'), (req, res) => {
        res.sendFile(path.join(FRONTEND_DIR, 'user.html'));
    });
    app.get('/saved-jobs.html', protectPage('seeker'), (req, res) => {
        res.sendFile(path.join(FRONTEND_DIR, 'saved-jobs.html'));
    });
    app.get('/applications.html', protectPage('seeker'), (req, res) => {
        res.sendFile(path.join(FRONTEND_DIR, 'applications.html'));
    });
    app.get('/apply.html', protectPage('seeker'), (req, res) => {
        res.sendFile(path.join(FRONTEND_DIR, 'apply.html'));
    });
    app.get('/recruiter.html', protectPage('recruiter'), (req, res) => {
        res.sendFile(path.join(FRONTEND_DIR, 'recruiter.html'));
    });
    app.get('/candidates.html', protectPage('recruiter'), (req, res) => {
        res.sendFile(path.join(FRONTEND_DIR, 'candidates.html'));
    });
    app.get('/admin.html', protectPage('admin'), (req, res) => {
        res.sendFile(path.join(FRONTEND_DIR, 'admin.html'));
    });
    app.get('/profile.html', protectPage('seeker', 'recruiter', 'admin'), (req, res) => {
        res.sendFile(path.join(FRONTEND_DIR, 'profile.html'));
    });

    // API Routes
    app.use('/api/auth', authRoutes);
    app.use('/api/jobs', jobRoutes);
    app.use('/api/applications', applicationRoutes);
    app.use('/api/saved-jobs', savedJobRoutes);
    app.use('/api/companies', companyRoutes);
    app.use('/api/users', userRoutes);
    app.use('/api/admin', adminRoutes);

    app.get('/api/health', (req, res) => {
        res.json({ status: 'ok', timestamp: new Date().toISOString() });
    });

    // Serve public frontend files
    app.use(express.static(FRONTEND_DIR));

    // API 404 handler
    app.use('/api/*', (req, res) => {
        res.status(404).json({ error: 'API endpoint not found.' });
    });

    // Global error handler (including Multer upload validation errors)
    app.use((err, req, res, next) => {
        if (err instanceof multer.MulterError) {
            if (err.code === 'LIMIT_FILE_SIZE') {
                return res.status(400).json({ error: 'Resume file is too large. Maximum size is 5 MB.' });
            }
            return res.status(400).json({ error: `File upload error: ${err.message}` });
        }
        if (err && err.message && err.message.includes('resume')) {
            return res.status(400).json({ error: err.message });
        }
        if (err && err.message && err.message.includes('MIME type')) {
            return res.status(400).json({ error: err.message });
        }
        console.error('Unhandled error:', err);
        return res.status(500).json({ error: 'Internal server error.' });
    });

    return app;
}

async function startServer(port = process.env.PORT || 3000) {
    await seedDatabase();
    const app = createApp();
    return new Promise((resolve) => {
        const server = app.listen(port, () => {
            console.log(`Job Portal server running at http://localhost:${server.address().port}`);
            resolve(server);
        });
    });
}

if (require.main === module) {
    startServer().catch((err) => {
        console.error('Failed to start server:', err);
        closeDb();
        process.exit(1);
    });
}

module.exports = { createApp, startServer };
