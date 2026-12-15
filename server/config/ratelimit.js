require('dotenv').config({ quiet: true });
const { rateLimit } = require('express-rate-limit');

// Validates that an environment variable is a positive integer, or returns a fallback value.
function positiveIntegerEnv(name, fallback) {
    const value = process.env[name];
    if (value === undefined) return fallback;

    const parsed = Number(value);
    if (!Number.isInteger(parsed) || parsed < 1) {
        throw new Error(`${name} must be a positive integer`);
    }
    return parsed;
}

const rateLimitWindowMs = positiveIntegerEnv("RATE_LIMIT_WINDOW_MS", 3 * 60 * 1000);
const apiRateLimitMax = positiveIntegerEnv("API_RATE_LIMIT_MAX", 100);
const authRateLimitMax = positiveIntegerEnv("AUTH_RATE_LIMIT_MAX", 10);

// Creates the rate limit 
const apiLimiter = rateLimit({
    windowMs: rateLimitWindowMs,
    limit: apiRateLimitMax,
    standardHeaders: "draft-8",
    legacyHeaders: false,
});

const authLimiter = rateLimit({
    windowMs: rateLimitWindowMs,
    limit: authRateLimitMax,
    standardHeaders: "draft-8",
    legacyHeaders: false,
});

module.exports = {apiLimiter, authLimiter}