import mongoose from 'mongoose';

/**
 * connectDB
 * 
 * Establishes connection to the MongoDB database.
 * Handles both local and cloud connection strings transparently.
 */
const connectDB = async () => {
    try {
        const conn = await mongoose.connect(process.env.MONGODB_URI);
        console.log(`MongoDB Connected: ${conn.connection.host}`);
        console.log(`Database Name: ${conn.connection.name}`);

    } catch (error) {
        console.error(`Error: ${error.message}`);
        process.exit(1);
    }
};

export default connectDB;
