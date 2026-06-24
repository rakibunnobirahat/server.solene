import crypto from 'crypto';
import User from '../models/User.js';
import { signToken } from '../auth/jwt.js';
import { ClientError } from '../utils/errorResponse.js';

/**
 * Constant-time string comparison so the setup key can't be guessed by
 * measuring response timing.
 */
const safeEqual = (a, b) => {
    const ab = Buffer.from(String(a));
    const bb = Buffer.from(String(b));
    if (ab.length !== bb.length) return false;
    return crypto.timingSafeEqual(ab, bb);
};

/**
 * Authenticate an admin by email + password.
 *
 * Returns `{ token, user }` on success. On any failure (unknown email or wrong
 * password) it throws a single generic error so the response can't be used to
 * enumerate which emails exist.
 */
export const loginUser = async ({ email, password }) => {
    if (!email || !password) {
        throw new ClientError('Email and password are required', 400);
    }

    const normalizedEmail = String(email).toLowerCase().trim();

    // passwordHash is select:false on the schema, so request it explicitly.
    const user = await User.findOne({ email: normalizedEmail }).select('+passwordHash');

    // Single generic 401 for both unknown email and wrong password (no enumeration).
    const invalid = () => new ClientError('Invalid email or password', 401);
    if (!user) {
        throw invalid();
    }

    const matches = await user.comparePassword(password);
    if (!matches) {
        throw invalid();
    }

    const token = signToken(user);
    return { token, user: user.toSafeObject() };
};

/**
 * Register a new admin account.
 *
 * This endpoint is intentionally NOT linked anywhere in the UI, and — more
 * importantly — it is gated by a secret `ADMIN_SETUP_KEY`. The frontend route
 * being "hidden" is not security (the API is public); the key is. If the key
 * is unset or doesn't match, registration is reported as disabled.
 */
export const registerUser = async ({ email, password, setupKey }) => {
    const SETUP_KEY = process.env.ADMIN_SETUP_KEY;

    // No key configured, or wrong/empty key supplied → registration is closed.
    if (!SETUP_KEY || !setupKey || !safeEqual(setupKey, SETUP_KEY)) {
        throw new ClientError('Registration is disabled', 403);
    }

    if (!email || !password) {
        throw new ClientError('Email and password are required', 400);
    }
    if (String(password).length < 8) {
        throw new ClientError('Password must be at least 8 characters', 400);
    }

    const normalizedEmail = String(email).toLowerCase().trim();
    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
        throw new ClientError('An account with this email already exists', 409);
    }

    const passwordHash = await User.hashPassword(password);
    const user = await User.create({ email: normalizedEmail, passwordHash, role: 'admin' });
    return { user: user.toSafeObject() };
};
