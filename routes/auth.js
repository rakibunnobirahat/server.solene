import User from '../models/User.js';
import { signToken } from '../auth/jwt.js';

/**
 * Authenticate an admin by email + password.
 *
 * Returns `{ token, user }` on success. On any failure (unknown email or wrong
 * password) it throws a single generic error so the response can't be used to
 * enumerate which emails exist.
 */
export const loginUser = async ({ email, password }) => {
    if (!email || !password) {
        throw new Error('Email and password are required');
    }

    const normalizedEmail = String(email).toLowerCase().trim();

    // passwordHash is select:false on the schema, so request it explicitly.
    const user = await User.findOne({ email: normalizedEmail }).select('+passwordHash');

    const INVALID = 'Invalid email or password';
    if (!user) {
        // Still run a comparison-shaped path is overkill here; just reject generically.
        throw new Error(INVALID);
    }

    const matches = await user.comparePassword(password);
    if (!matches) {
        throw new Error(INVALID);
    }

    const token = signToken(user);
    return { token, user: user.toSafeObject() };
};
