/**
 * JWT helpers — thin wrappers around `jsonwebtoken` so the signing policy
 * (secret, expiry, claims) lives in one place.
 *
 * The secret is read lazily inside each function (not at module load) because
 * ES module imports are evaluated before `dotenv.config()` runs in server.js.
 */
import jwt from 'jsonwebtoken';

const getSecret = () => {
    const secret = process.env.JWT_SECRET;
    if (!secret) {
        // Fail fast rather than silently issuing tokens signed with `undefined`.
        throw new Error('JWT_SECRET is not set. Add it to server/.env before starting the server.');
    }
    return secret;
};

/**
 * Sign a token for an authenticated user document.
 */
export const signToken = (user) => {
    const expiresIn = process.env.JWT_EXPIRES_IN || '8h';
    return jwt.sign(
        { sub: String(user._id), role: user.role, email: user.email },
        getSecret(),
        { expiresIn }
    );
};

/**
 * Verify a token string. Returns the decoded payload, or throws if invalid/expired.
 */
export const verifyToken = (token) => {
    return jwt.verify(token, getSecret());
};
