import { z } from 'zod';
import { ClientError } from '../utils/errorResponse.js';

/**
 * Request-body schemas. zod objects strip unknown keys by default, which also
 * closes mass-assignment: a client can't sneak `status`, `_id`, timestamps,
 * etc. into a create payload — those keys are dropped before they reach Mongoose.
 */

const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'must be in YYYY-MM-DD format');
const durationEnum = z.enum(['30 min', '45 min', '60 min']);
const statusEnum = z.enum(['Booked', 'Confirmed', 'Cancelled', 'Missed', 'Completed']);

export const bookingCreateSchema = z.object({
    treatment: z.string().trim().min(1, 'is required'),
    date: dateString,
    time: z.string().trim().min(1, 'is required'),
    duration: durationEnum,
    firstName: z.string().trim().min(1, 'is required'),
    lastName: z.string().trim().min(1, 'is required'),
    email: z.email('must be a valid email'),
    phone: z.string().trim().min(1, 'is required'),
    notes: z.string().trim().optional().default(''),
    price: z.coerce.string().optional().default(''),
});

export const bookingPatchSchema = z.object({
    status: statusEnum,
    date: dateString.optional(),
    time: z.string().trim().min(1).optional(),
});

export const treatmentCreateSchema = z.object({
    name: z.string().trim().min(1, 'is required'),
    description: z.string().trim().optional().default(''),
    price: z.coerce.string().optional().default(''),
    icon: z.string().trim().optional().default(''),
});

export const loginSchema = z.object({
    email: z.email('must be a valid email'),
    password: z.string().min(1, 'is required'),
});

export const registerCredentialsSchema = z.object({
    email: z.email('must be a valid email'),
    password: z.string().min(8, 'must be at least 8 characters'),
});

/**
 * Validate `data` against `schema`. Returns the parsed (and stripped) value,
 * or throws a ClientError(400) with a concise, client-safe message naming the
 * offending field.
 */
export const validate = (schema, data) => {
    const result = schema.safeParse(data);
    if (!result.success) {
        const issue = result.error.issues[0];
        const path = issue.path.join('.');
        const message = path ? `${path}: ${issue.message}` : issue.message;
        throw new ClientError(message, 400);
    }
    return result.data;
};
