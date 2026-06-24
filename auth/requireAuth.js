/**
 * Auth guard for the raw-Node request handler.
 *
 * This is the actual security boundary — the frontend route guard is only UX.
 * Every protected route calls `requireAuth(req)`; on failure it throws, and the
 * caller responds with 401 via `sendUnauthorized`.
 */
import { verifyToken } from './jwt.js';

class AuthError extends Error {}

/**
 * Extract and verify the Bearer token from the request.
 * Returns the decoded JWT payload on success; throws AuthError otherwise.
 */
export const requireAuth = (req) => {
    const header = req.headers['authorization'] || '';
    const [scheme, token] = header.split(' ');

    if (scheme !== 'Bearer' || !token) {
        throw new AuthError('Missing or malformed Authorization header');
    }

    try {
        return verifyToken(token);
    } catch {
        // Covers expired, tampered, and malformed tokens alike — no detail leaked.
        throw new AuthError('Invalid or expired token');
    }
};

/**
 * Returns true if the error came from requireAuth (vs. an unexpected server error).
 */
export const isAuthError = (error) => error instanceof AuthError;

/**
 * Write a generic 401 response. Keeps CORS headers intact.
 */
export const sendUnauthorized = (res, headers, message = 'Authentication required') => {
    res.writeHead(401, headers);
    res.end(JSON.stringify({ success: false, error: message }));
};
