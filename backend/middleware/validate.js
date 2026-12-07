function sanitizeText(value, maxLength = 500) {
    if (value === null || value === undefined) return '';
    return String(value).trim().slice(0, maxLength);
}

function isValidEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(email || '').trim());
}

function isValidUsername(username) {
    return /^[a-zA-Z0-9_.-]{3,30}$/.test(String(username || '').trim());
}

function isValidUrl(url) {
    if (!url) return true;
    try {
        const parsed = new URL(url);
        return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch (_) {
        return false;
    }
}

function parsePositiveInt(value, fallback = null) {
    if (value === undefined || value === null || value === '') return fallback;
    const num = Number.parseInt(value, 10);
    if (Number.isNaN(num) || num < 0) return fallback;
    return num;
}

module.exports = {
    sanitizeText,
    isValidEmail,
    isValidUsername,
    isValidUrl,
    parsePositiveInt
};
