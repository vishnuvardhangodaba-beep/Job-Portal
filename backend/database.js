const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');
const session = require('express-session');

const ROOT_DIR = path.resolve(__dirname, '..');
const DEFAULT_DB_PATH = path.join(ROOT_DIR, 'database', 'job_portal.db');
const SCHEMA_PATH = path.join(ROOT_DIR, 'database', 'schema.sql');

function resolveDbPath() {
    const raw = process.env.DB_PATH || DEFAULT_DB_PATH;
    return path.isAbsolute(raw) ? raw : path.resolve(ROOT_DIR, raw);
}

let dbInstance = null;

function getDb() {
    if (dbInstance) {
        return dbInstance;
    }

    const dbPath = resolveDbPath();
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });

    const db = new DatabaseSync(dbPath);
    db.exec('PRAGMA foreign_keys = ON;');
    db.exec('PRAGMA journal_mode = WAL;');

    const schemaSql = fs.readFileSync(SCHEMA_PATH, 'utf8');
    db.exec(schemaSql);

    dbInstance = db;
    return dbInstance;
}

function closeDb() {
    if (dbInstance) {
        dbInstance.close();
        dbInstance = null;
    }
}

/**
 * Persistent Express session store backed by SQLite sessions table.
 */
class SQLiteSessionStore extends session.Store {
    constructor(db) {
        super();
        this.db = db;
        this.cleanupInterval = setInterval(() => {
            try {
                this.db.prepare('DELETE FROM sessions WHERE expired < ?').run(Date.now());
            } catch (_) {
                // Ignore cleanup errors during shutdown
            }
        }, 15 * 60 * 1000);
        if (this.cleanupInterval.unref) {
            this.cleanupInterval.unref();
        }
    }

    get(sid, callback) {
        try {
            const row = this.db
                .prepare('SELECT sess, expired FROM sessions WHERE sid = ?')
                .get(sid);
            if (!row) {
                return callback(null, null);
            }
            if (row.expired < Date.now()) {
                this.destroy(sid, () => callback(null, null));
                return;
            }
            const sess = JSON.parse(row.sess);
            return callback(null, sess);
        } catch (err) {
            return callback(err);
        }
    }

    set(sid, sess, callback) {
        try {
            const maxAge = sess && sess.cookie && typeof sess.cookie.maxAge === 'number'
                ? sess.cookie.maxAge
                : 24 * 60 * 60 * 1000;
            const expired = Date.now() + maxAge;
            const data = JSON.stringify(sess);
            this.db
                .prepare(
                    `INSERT INTO sessions (sid, sess, expired)
                     VALUES (?, ?, ?)
                     ON CONFLICT(sid) DO UPDATE SET sess = excluded.sess, expired = excluded.expired`
                )
                .run(sid, data, expired);
            if (callback) callback(null);
        } catch (err) {
            if (callback) callback(err);
        }
    }

    destroy(sid, callback) {
        try {
            this.db.prepare('DELETE FROM sessions WHERE sid = ?').run(sid);
            if (callback) callback(null);
        } catch (err) {
            if (callback) callback(err);
        }
    }

    touch(sid, sess, callback) {
        try {
            const maxAge = sess && sess.cookie && typeof sess.cookie.maxAge === 'number'
                ? sess.cookie.maxAge
                : 24 * 60 * 60 * 1000;
            const expired = Date.now() + maxAge;
            this.db
                .prepare('UPDATE sessions SET expired = ? WHERE sid = ?')
                .run(expired, sid);
            if (callback) callback(null);
        } catch (err) {
            if (callback) callback(err);
        }
    }
}

module.exports = {
    getDb,
    closeDb,
    resolveDbPath,
    SQLiteSessionStore
};
