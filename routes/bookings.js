import Booking from "../models/Booking.js";
import { ClientError } from "../utils/errorResponse.js";

/**
 * Get all bookings from the database.
 */
export const getAllBookings = async () => {
    try {
        const bookings = await Booking.find().sort({ createdAt: -1 });
        return bookings;
    } catch (error) {
        console.error("Database query failed for bookings:", error);
        throw error;
    }
};

/**
 * Get a single booking from the database by ID.
 */
export const getBookingById = async (id) => {
    try {
        const booking = await Booking.findById(id);
        return booking;
    } catch (error) {
        console.error("Database query failed for booking by ID:", error);
        throw error;
    }
};

/**
 * Get booked (occupied) time slots for a specific date.
 * Only returns slots from non-cancelled bookings.
 */
export const getBookedSlots = async (date) => {
    try {
        const bookings = await Booking.find({
            date,
            status: { $ne: 'Cancelled' }
        }).select('time -_id');
        return bookings.map(b => b.time);
    } catch (error) {
        console.error("Database query failed for booked slots:", error);
        throw error;
    }
};

/**
 * Create a new booking in the database.
 * Rejects if the date+time slot is already occupied.
 */
export const createBooking = async (bookingData) => {
    try {
        // Check for existing non-cancelled booking at this date+time
        const existing = await Booking.findOne({
            date: bookingData.date,
            time: bookingData.time,
            status: { $ne: 'Cancelled' }
        });
        if (existing) {
            throw new ClientError(`The ${bookingData.time} slot on ${bookingData.date} is already booked. Please choose a different time.`, 409);
        }
        const newBooking = new Booking({
            treatment: bookingData.treatment,
            date: bookingData.date,
            time: bookingData.time,
            duration: bookingData.duration,
            firstName: bookingData.firstName,
            lastName: bookingData.lastName,
            email: bookingData.email,
            phone: bookingData.phone,
            notes: bookingData.notes,
            price: bookingData.price
        });
        const savedBooking = await newBooking.save();
        return savedBooking;
    } catch (error) {
        console.error("Database insert failed for booking:", error);
        throw error;
    }
};

/**
 * Update the status (and optionally date/time) of an existing booking.
 */
export const updateBookingStatus = async (id, status, extraFields = {}) => {
    try {
        const updatedBooking = await Booking.findByIdAndUpdate(
            id,
            { status, ...extraFields },
            { new: true, runValidators: true }
        );
        return updatedBooking;
    } catch (error) {
        console.error("Database update failed for booking:", error);
        throw error;
    }
};
