/**
 * One-off admin provisioning script.
 *
 * Usage:
 *   node scripts/createAdmin.js <email> <password>
 *   npm run create-admin -- <email> <password>
 *
 * Creates a new admin user, or updates the password if the email already exists.
 * Passwords are bcrypt-hashed by the User model — no plaintext is ever stored.
 */
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import connectDB from '../config/db.js';
import User from '../models/User.js';

dotenv.config();

const run = async () => {
    const [, , email, password] = process.argv;

    if (!email || !password) {
        console.error('Usage: node scripts/createAdmin.js <email> <password>');
        process.exit(1);
    }

    if (password.length < 8) {
        console.error('Password must be at least 8 characters.');
        process.exit(1);
    }

    await connectDB();

    try {
        const passwordHash = await User.hashPassword(password);
        const normalizedEmail = email.toLowerCase().trim();

        const existing = await User.findOne({ email: normalizedEmail });
        if (existing) {
            existing.passwordHash = passwordHash;
            await existing.save();
            console.log(`Updated password for existing admin: ${normalizedEmail}`);
        } else {
            await User.create({ email: normalizedEmail, passwordHash, role: 'admin' });
            console.log(`Created admin user: ${normalizedEmail}`);
        }
    } catch (error) {
        console.error('Failed to create admin:', error.message);
        process.exitCode = 1;
    } finally {
        await mongoose.connection.close();
    }
};

run();
