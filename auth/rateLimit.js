/**
 * Minimal in-memory rate limiter (sliding window).
 *
 * Keyed by an arbitrary string (we use client IP). State lives in process
 * memory, so it's correct for a SINGLE instance — it resets on restart and is
 * not shared across instances. For a multi-instance deployment, back this with
 * Redis/Mongo instead.
 */
const buckets = new Map(); // key -> number[] of hit timestamps (ms)
let lastSweep = Date.now();

// Periodically drop fully-expired buckets so the Map can't grow unbounded.
const sweep = (now, windowMs) => {
    if (now - lastSweep < windowMs) return;
    lastSweep = now;
    const cutoff = now - windowMs;
    for (const [key, hits] of buckets) {
        const fresh = hits.filter(ts => ts > cutoff);
        if (fresh.length) buckets.set(key, fresh);
        else buckets.delete(key);
    }
};

/**
 * Record an attempt for `key` and report whether it's allowed.
 * Returns { allowed, retryAfter } where retryAfter is whole seconds.
 */
export const checkRateLimit = (key, { limit, windowMs }) => {
    const now = Date.now();
    sweep(now, windowMs);

    const windowStart = now - windowMs;
    const hits = (buckets.get(key) || []).filter(ts => ts > windowStart);

    if (hits.length >= limit) {
        const retryAfter = Math.ceil((hits[0] + windowMs - now) / 1000);
        return { allowed: false, retryAfter: Math.max(retryAfter, 1) };
    }

    hits.push(now);
    buckets.set(key, hits);
    return { allowed: true, retryAfter: 0 };
};

/**
 * Best-effort client IP. Render (and most proxies) set x-forwarded-for; the
 * first hop is the original client. Falls back to the socket address.
 */
export const getClientIp = (req) => {
    const xff = req.headers['x-forwarded-for'];
    if (typeof xff === 'string' && xff.length) {
        return xff.split(',')[0].trim();
    }
    return req.socket?.remoteAddress || 'unknown';
};
