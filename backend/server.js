if (process.env.NODE_ENV !== 'test') {
    require('dotenv').config();
}
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const session = require('express-session');
const multer = require('multer');

const { getDb, closeDb, resolveDbPath, resolveUploadDir, SQLiteSessionStore } = require('./database');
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
    const isProduction = process.env.NODE_ENV === 'production';

    app.disable('x-powered-by');
    app.set('trust proxy', 1);

    const configuredSecret = (process.env.SESSION_SECRET || '').trim();
    const placeholderSecret = 'replace_with_a_long_random_secret_key_for_sessions';
    if (isProduction && (!configuredSecret || configuredSecret === placeholderSecret)) {
        console.warn(
            'WARNING: SESSION_SECRET is missing or using the placeholder value in production. ' +
            'Set a strong random SESSION_SECRET environment variable so sessions persist across restarts.'
        );
    }
    const sessionSecret = configuredSecret || crypto.randomBytes(32).toString('hex');

    // Basic security headers
    app.use((req, res, next) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('X-Frame-Options', 'SAMEORIGIN');
        res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
        next();
    });

    // Optional CORS support if CORS_ORIGIN is explicitly configured
    const allowedOrigins = (process.env.CORS_ORIGIN || '')
        .split(',')
        .map((o) => o.trim())
        .filter(Boolean);

    if (allowedOrigins.length > 0) {
        app.use((req, res, next) => {
            const origin = req.headers.origin;
            if (origin && allowedOrigins.includes(origin)) {
                res.setHeader('Access-Control-Allow-Origin', origin);
                res.setHeader('Vary', 'Origin');
                res.setHeader('Access-Control-Allow-Credentials', 'true');
                res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
                res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
                if (req.method === 'OPTIONS') {
                    return res.sendStatus(204);
                }
            }
            next();
        });
    }

    app.use(express.json({ limit: '1mb' }));
    app.use(express.urlencoded({ extended: true, limit: '1mb' }));
    app.use((req, res, next) => {
        if (!req.body) req.body = {};
        next();
    });

    app.use(
        session({
            secret: sessionSecret,
            resave: false,
            saveUninitialized: false,
            proxy: isProduction,
            store: new SQLiteSessionStore(db),
            cookie: {
                httpOnly: true,
                sameSite: 'lax',
                secure: isProduction,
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
        try {
            db.prepare('SELECT 1 AS ok').get();
            res.json({ status: 'ok', database: 'connected', timestamp: new Date().toISOString() });
        } catch (err) {
            console.error('Health check failed:', err);
            res.status(503).json({ status: 'error', database: 'unavailable' });
        }
    });

    // Serve public frontend files
    app.use(express.static(FRONTEND_DIR));

    // API 404 handler
    app.use('/api/*', (req, res) => {
        res.status(404).json({ error: 'API endpoint not found.' });
    });

    // Global error handler (including Multer upload and JSON parse validation errors)
    app.use((err, req, res, next) => {
        if (err && err.type === 'entity.parse.failed') {
            return res.status(400).json({ error: 'Invalid JSON request body.' });
        }
        if (err instanceof multer.MulterError) {
            if (err.code === 'LIMIT_FILE_SIZE') {
                return res.status(400).json({ error: 'Resume file is too large. Maximum size is 5 MB.' });
            }
            return res.status(400).json({ error: `File upload error: ${err.message}` });
        }
        if (err && err.message && (err.message.includes('resume') || err.message.includes('MIME type'))) {
            return res.status(400).json({ error: err.message });
        }
        console.error('Unhandled error:', err);
        return res.status(500).json({ error: 'Internal server error.' });
    });

    return app;
}

async function startServer(port = Number(process.env.PORT) || 3000, host = process.env.HOST || '0.0.0.0') {
    await seedDatabase();
    const app = createApp();
    return new Promise((resolve, reject) => {
        const server = app.listen(port, host, () => {
            const addr = server.address();
            console.log(`Job Portal server running on http://${host}:${addr.port}`);
            console.log(`SQLite DB: ${resolveDbPath()}`);
            console.log(`Uploads Dir: ${resolveUploadDir()}`);
            resolve(server);
        });
        server.on('error', reject);
    });
}

if (require.main === module) {
    let activeServer = null;

    startServer()
        .then((server) => {
            activeServer = server;
        })
        .catch((err) => {
            console.error('Failed to start server:', err);
            closeDb();
            process.exit(1);
        });

    const shutdown = (signal) => {
        console.log(`Received ${signal}. Shutting down gracefully...`);
        if (activeServer) {
            activeServer.close(() => {
                closeDb();
                process.exit(0);
            });
        } else {
            closeDb();
            process.exit(0);
        }
    };

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
}

module.exports = { createApp, startServer };
