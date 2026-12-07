const { getDb } = require('../database');

/**
 * Ensures the request has a valid authenticated session and active user account.
 */
function requireAuth(req, res, next) {
    if (!req.session || !req.session.userId) {
        return res.status(401).json({ error: 'Authentication required. Please log in.' });
    }

    const db = getDb();
    const user = db
        .prepare(
            `SELECT id, username, full_name, email, role, phone, location, headline, skills, experience, bio, resume_path, resume_original_name, is_active, created_at
             FROM users WHERE id = ?`
        )
        .get(req.session.userId);

    if (!user || !user.is_active) {
        req.session.destroy(() => {});
        return res.status(401).json({ error: 'Account is inactive or no longer exists.' });
    }

    req.user = user;
    next();
}

/**
 * Attaches req.user if logged in, without blocking unauthenticated visitors.
 */
function optionalAuth(req, res, next) {
    if (!req.session || !req.session.userId) {
        req.user = null;
        return next();
    }

    const db = getDb();
    const user = db
        .prepare(
            `SELECT id, username, full_name, email, role, is_active
             FROM users WHERE id = ?`
        )
        .get(req.session.userId);

    req.user = user && user.is_active ? user : null;
    next();
}

/**
 * Restricts route access to one or more allowed roles.
 */
function requireRole(...allowedRoles) {
    return (req, res, next) => {
        if (!req.user) {
            return res.status(401).json({ error: 'Authentication required.' });
        }
        if (!allowedRoles.includes(req.user.role)) {
            return res.status(403).json({ error: 'Access denied. Insufficient permissions.' });
        }
        next();
    };
}

/**
 * Server-side guard for protected HTML pages so unauthorized users cannot view them directly.
 */
function protectPage(...allowedRoles) {
    return (req, res, next) => {
        if (!req.session || !req.session.userId) {
            const nextUrl = encodeURIComponent(req.originalUrl || '/');
            return res.redirect(`/login.html?next=${nextUrl}`);
        }

        const db = getDb();
        const user = db
            .prepare('SELECT id, role, is_active FROM users WHERE id = ?')
            .get(req.session.userId);

        if (!user || !user.is_active) {
            req.session.destroy(() => {});
            return res.redirect('/login.html');
        }

        if (allowedRoles.length > 0 && !allowedRoles.includes(user.role)) {
            const dashboardByRole = {
                seeker: '/user.html',
                recruiter: '/recruiter.html',
                admin: '/admin.html'
            };
            return res.redirect(dashboardByRole[user.role] || '/index.html');
        }

        next();
    };
}

module.exports = {
    requireAuth,
    optionalAuth,
    requireRole,
    protectPage
};
