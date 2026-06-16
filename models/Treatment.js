import mongoose from 'mongoose';

/**
 * Treatment Schema
 *
 * Defines the structure for spa services / treatments offered.
 * - name: The display name of the treatment.
 * - description: A brief summary of what the treatment involves.
 * - price: The price string (e.g. "$180" or "$12/unit").
 */
const treatmentSchema = mongoose.Schema({
    name: {
        type: String,
        required: [true, 'Please add a treatment name']
    },
    description: {
        type: String,
        default: ''
    },
    price: {
        type: String,
        default: ''
    },
    icon: {
        type: String,
        default: ''
    }
}, {
    timestamps: true // Automatically adds createdAt and updatedAt fields
});

export default mongoose.model('Treatment', treatmentSchema);
