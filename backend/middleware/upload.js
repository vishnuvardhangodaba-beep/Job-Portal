const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const { resolveUploadDir } = require('../database');

const UPLOAD_DIR = resolveUploadDir();
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const ALLOWED_EXTENSIONS = new Set(['.pdf', '.doc', '.docx']);
const ALLOWED_MIME_TYPES = new Set([
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/octet-stream' // Some browsers/tools send generic octet-stream for .docx/.doc; extension is still strictly checked
]);

const MAX_RESUME_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        const dir = resolveUploadDir();
        fs.mkdirSync(dir, { recursive: true });
        cb(null, dir);
    },
    filename: (req, file, cb) => {
        const ext = path.extname(file.originalname || '').toLowerCase();
        const uniqueId = crypto.randomBytes(16).toString('hex');
        cb(null, `resume-${Date.now()}-${uniqueId}${ext}`);
    }
});

function resumeFileFilter(req, file, cb) {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const mime = (file.mimetype || '').toLowerCase();

    if (!ALLOWED_EXTENSIONS.has(ext)) {
        return cb(new Error('Invalid resume file type. Only PDF, DOC, and DOCX files are allowed.'));
    }
    if (!ALLOWED_MIME_TYPES.has(mime)) {
        return cb(new Error('Unsupported file MIME type. Please upload a valid PDF, DOC, or DOCX resume.'));
    }
    cb(null, true);
}

const uploadResume = multer({
    storage,
    limits: {
        fileSize: MAX_RESUME_SIZE_BYTES
    },
    fileFilter: resumeFileFilter
});

module.exports = {
    UPLOAD_DIR,
    getUploadDir: resolveUploadDir,
    MAX_RESUME_SIZE_BYTES,
    uploadResume
};
