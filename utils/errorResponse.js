import mongoose from 'mongoose';

/**
 * Errors we *intentionally* surface to the client — business rules (e.g. a slot
 * is already booked) and similar. Throw these from route/service code when the
 * message is safe and useful for the caller to see.
 */
export class ClientError extends Error {
    constructor(message, status = 400) {
        super(message);
        this.name = 'ClientError';
        this.status = status;
    }
}

/**
 * Map any thrown error to a client-safe { status, message } pair.
 *
 * The goal is to never leak internals (DB driver text, stack traces, Mongoose
 * CastError details). Only three kinds of message reach the client:
 *   - ClientError            → our own intentional, safe messages
 *   - Mongoose ValidationError → describes the caller's own input (safe)
 *   - SyntaxError            → malformed JSON body (safe, generic)
 * Everything else collapses to a single generic message.
 */
export const toClientError = (error, fallbackStatus = 500) => {
    if (error instanceof ClientError) {
        return { status: error.status, message: error.message };
    }
    if (error instanceof mongoose.Error.ValidationError) {
        const message = Object.values(error.errors).map(e => e.message).join('; ');
        return { status: 400, message: message || 'Validation failed' };
    }
    if (error instanceof SyntaxError) {
        return { status: 400, message: 'Invalid JSON in request body' };
    }
    return { status: fallbackStatus, message: 'Something went wrong. Please try again.' };
};
