import mongoose from 'mongoose';

/**
 * Booking Schema
 * 
 * Defines the structure for appointment bookings.
 */
const bookingSchema = mongoose.Schema({
    treatment: {
        type: String,
        required: [true, 'Please select a treatment']
    },
    date: {
        type: String,
        required: [true, 'Please select a date']
    },
    time: {
        type: String,
        required: [true, 'Please select a time slot']
    },
    duration: {
        type: String,
        required: [true, 'Please select a session duration'],
        enum: ['30 min', '45 min', '60 min']
    },
    firstName: {
        type: String,
        required: [true, 'Please add a first name']
    },
    lastName: {
        type: String,
        required: [true, 'Please add a last name']
    },
    email: {
        type: String,
        required: [true, 'Please add an email']
    },
    phone: {
        type: String,
        required: [true, 'Please add a phone number']
    },
    notes: {
        type: String,
        default: ''
    },
    price: {
        type: String,
        default: ''
    },
    status: {
        type: String,
        required: true,
        enum: ['Booked', 'Confirmed', 'Cancelled', 'Missed', 'Completed'],
        default: 'Booked'
    }
}, {
    timestamps: true // Automatically adds createdAt and updatedAt fields
});

export default mongoose.model('Booking', bookingSchema);
