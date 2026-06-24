import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

/**
 * User Schema
 *
 * Represents an admin operator who can sign in to the dashboard.
 * Passwords are never stored in plaintext — only the bcrypt hash is persisted,
 * and `passwordHash` is excluded from query results by default (`select: false`).
 */
const userSchema = mongoose.Schema({
    email: {
        type: String,
        required: [true, 'Please add an email'],
        unique: true,
        lowercase: true,
        trim: true
    },
    passwordHash: {
        type: String,
        required: true,
        select: false // never returned unless explicitly requested with .select('+passwordHash')
    },
    role: {
        type: String,
        enum: ['admin'],
        default: 'admin'
    }
}, {
    timestamps: true
});

const SALT_ROUNDS = 12;

/**
 * Convenience: set `.password` (virtual-ish) and have it hashed on save.
 * Callers set `user.passwordHash = await User.hashPassword(plain)` directly,
 * but this static keeps the hashing policy in one place.
 */
userSchema.statics.hashPassword = function (plainPassword) {
    return bcrypt.hash(plainPassword, SALT_ROUNDS);
};

/**
 * Compare a candidate plaintext password against the stored hash.
 * Requires the document to have been loaded with `.select('+passwordHash')`.
 */
userSchema.methods.comparePassword = function (candidatePassword) {
    return bcrypt.compare(candidatePassword, this.passwordHash);
};

/**
 * Return a client-safe representation (never leaks the hash).
 */
userSchema.methods.toSafeObject = function () {
    return {
        id: this._id,
        email: this.email,
        role: this.role
    };
};

export default mongoose.model('User', userSchema);
