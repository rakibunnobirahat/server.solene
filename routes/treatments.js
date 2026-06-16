// models/treatmentService.js (or similar filename)
import Treatment from "../models/Treatment.js";

// Export a function instead of a raw variable
const getAllTreatments = async () => {
    try {
        const treatments = await Treatment.find();
        return treatments;
    } catch (error) {
        console.error("Database query failed:", error);
        throw error;
    }
}

export default getAllTreatments;