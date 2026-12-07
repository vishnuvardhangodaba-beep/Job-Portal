const { getDb } = require('../database');
const { sanitizeText, isValidUrl } = require('../middleware/validate');

function listCompanies(req, res) {
    try {
        const db = getDb();
        const companies = db
            .prepare(
                `SELECT c.*, COUNT(j.id) AS open_jobs_count
                 FROM companies c
                 LEFT JOIN jobs j ON j.company_id = c.id AND j.status = 'Open'
                 GROUP BY c.id
                 ORDER BY open_jobs_count DESC, c.name ASC`
            )
            .all();
        return res.json({ companies });
    } catch (err) {
        console.error('listCompanies error:', err);
        return res.status(500).json({ error: 'Failed to load companies.' });
    }
}

function getMyCompany(req, res) {
    try {
        const db = getDb();
        const company = db
            .prepare('SELECT * FROM companies WHERE recruiter_id = ?')
            .get(req.user.id);
        return res.json({ company: company || null });
    } catch (err) {
        console.error('getMyCompany error:', err);
        return res.status(500).json({ error: 'Failed to load company profile.' });
    }
}

function upsertMyCompany(req, res) {
    try {
        const name = sanitizeText(req.body.name, 120);
        const industry = sanitizeText(req.body.industry, 80);
        const website = sanitizeText(req.body.website, 250);
        const location = sanitizeText(req.body.location, 120);
        const size = sanitizeText(req.body.size, 60);
        const description = sanitizeText(req.body.description, 2000);
        const logo_url = sanitizeText(req.body.logo_url, 300);

        if (!name || name.length < 2) {
            return res.status(400).json({ error: 'Company name is required (min 2 characters).' });
        }
        if (website && !isValidUrl(website)) {
            return res.status(400).json({ error: 'Website URL must start with http:// or https://.' });
        }
        if (logo_url && !isValidUrl(logo_url)) {
            return res.status(400).json({ error: 'Logo URL must start with http:// or https://.' });
        }

        const db = getDb();
        const existing = db
            .prepare('SELECT id FROM companies WHERE recruiter_id = ?')
            .get(req.user.id);

        if (existing) {
            db.prepare(
                `UPDATE companies
                 SET name = ?, logo_url = ?, industry = ?, website = ?, location = ?, size = ?, description = ?, updated_at = CURRENT_TIMESTAMP
                 WHERE recruiter_id = ?`
            ).run(name, logo_url, industry, website, location, size, description, req.user.id);
        } else {
            db.prepare(
                `INSERT INTO companies (recruiter_id, name, logo_url, industry, website, location, size, description)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
            ).run(req.user.id, name, logo_url, industry, website, location, size, description);
        }

        const company = db
            .prepare('SELECT * FROM companies WHERE recruiter_id = ?')
            .get(req.user.id);

        return res.json({
            message: 'Company profile saved successfully.',
            company
        });
    } catch (err) {
        console.error('upsertMyCompany error:', err);
        return res.status(500).json({ error: 'Failed to save company profile.' });
    }
}

module.exports = {
    listCompanies,
    getMyCompany,
    upsertMyCompany
};
