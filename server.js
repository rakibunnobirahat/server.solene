import http from 'http';
import connectDB from './config/db.js';
import getAllTreatments from './routes/treatments.js';
import { getAllBookings, getBookedSlots, createBooking, updateBookingStatus, getBookingById } from './routes/bookings.js';
import dotenv from 'dotenv';
import Treatment from './models/Treatment.js';
dotenv.config();

const PORT = process.env.PORT;
// Array of allowed client origins
const allowedOrigins = process.env.ALLOWED_ORIGINS.split(';');
connectDB();

const server = http.createServer(
    async (req, res) => {

        // Capture the incoming origin from the frontend request
        const requestOrigin = req.headers.origin;
        // console.log(`Request Origin: ${requestOrigin}`);
        // console.log(`Allowed Origin: ${allowedOrigins}`);
        // console.log(allowedOrigins.includes(requestOrigin.toString()))

        // Base headers template
        const corsHeaders = {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Methods': 'POST, GET, OPTIONS, PATCH',
            'Access-Control-Allow-Headers': 'Content-Type'
        };

        // Dynamically append the origin if it matches your whitelist
        if (allowedOrigins.includes(requestOrigin)) {
            corsHeaders['Access-Control-Allow-Origin'] = requestOrigin;
        }

        // Handle standard CORS preflight check
        if (req.method === 'OPTIONS') {
            res.writeHead(204, corsHeaders);
            res.end();
            return;
        }

        // Route: GET /api
        if (req.url == '/api') {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end('Hello, this is a pure Node.js server!\n');
        }

        // 
        else if (req.url === '/') {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end('Home');
        }

        // Route: GET /api/treatments
        else if (req.url == '/api/treatments' && req.method == 'GET') {
            res.writeHead(200, corsHeaders);

            const treatmentData = await getAllTreatments();

            res.end(JSON.stringify({
                "method": req.method,
                "url": req.url,
                "success": true,
                "data": treatmentData
            }));
        }

        // Route: POST /api/treatments
        else if (req.url == '/api/treatments' && req.method == 'POST') {
            let body = '';

            // 1. Listen for incoming stream chunks and append them to a string
            req.on('data', chunk => {
                body += chunk.toString();
            });

            // 2. Once the complete stream payload arrives, run your backend logic
            req.on('end', async () => {
                try {
                    // Check if the body is completely empty before parsing
                    if (!body) {
                        res.writeHead(400);
                        res.end(JSON.stringify({ success: false, error: "Empty request payload body" }));
                        return;
                    }

                    // Parse the string into a valid JavaScript Object
                    const parsedData = JSON.parse(body);

                    // 3. Instantiate your schema structural model with the input data
                    const newTreatment = new Treatment({
                        name: parsedData.name,
                        description: parsedData.description,
                        price: parsedData.price,
                        icon: parsedData.icon
                    });

                    // 4. Save to MongoDB (Mongoose validates fields automatically here)
                    const savedTreatment = await newTreatment.save();

                    // 5. Respond back to the React client with a 201 Created status code
                    res.writeHead(201, corsHeaders);
                    res.end(JSON.stringify({
                        success: true,
                        message: "Treatment successfully created!",
                        data: savedTreatment
                    }));

                } catch (error) {
                    // Handle validation errors (e.g., missing fields, duplicate emails) or JSON syntax errors
                    console.error("Error processing POST request:", error.message);

                    res.writeHead(400);
                    res.end(JSON.stringify({
                        success: false,
                        error: error.name === 'ValidationError' ? error.message : "Invalid JSON format received"
                    }));
                }
            });
            return;
        }

        // Route: DELETE /api/treatments/:id
        else if (req.url.startsWith('/api/treatments/') && req.method == 'DELETE') {
            const urlParts = req.url.split('/');
            const treatmentId = urlParts[urlParts.length - 1];
            try {
                const deletedTreatment = await Treatment.findByIdAndDelete(treatmentId);
                if (!deletedTreatment) {
                    res.writeHead(404, corsHeaders);
                    res.end(JSON.stringify({ success: false, error: "Treatment not found" }));
                    return;
                }
                res.writeHead(200, corsHeaders);
                res.end(JSON.stringify({
                    success: true,
                    message: "Treatment successfully deleted!",
                    data: deletedTreatment
                }));
            } catch (error) {
                console.error("Error processing DELETE request for treatments:", error.message);
                res.writeHead(400, corsHeaders);
                res.end(JSON.stringify({
                    success: false,
                    error: error.message
                }));
            }
        }

        // Route: GET /api/bookings
        else if (req.url == '/api/bookings' && req.method == 'GET') {
            try {
                const bookingData = await getAllBookings();
                res.writeHead(200, corsHeaders);
                res.end(JSON.stringify({
                    success: true,
                    data: bookingData
                }));
            } catch (error) {
                console.error("Error fetching bookings:", error.message);
                res.writeHead(500, corsHeaders);
                res.end(JSON.stringify({ success: false, error: error.message }));
            }
        }

        // Route: GET /api/bookings/slots?date=YYYY-MM-DD
        else if (req.url.startsWith('/api/bookings/slots') && req.method == 'GET') {
            try {
                const urlObj = new URL(req.url, `http://${req.headers.host}`);
                const date = urlObj.searchParams.get('date');
                if (!date) {
                    res.writeHead(400, corsHeaders);
                    res.end(JSON.stringify({ success: false, error: "Missing 'date' query parameter" }));
                    return;
                }
                const bookedSlots = await getBookedSlots(date);
                res.writeHead(200, corsHeaders);
                res.end(JSON.stringify({
                    success: true,
                    date,
                    bookedSlots
                }));
            } catch (error) {
                console.error("Error fetching booked slots:", error.message);
                res.writeHead(500, corsHeaders);
                res.end(JSON.stringify({ success: false, error: error.message }));
            }
        }

        // Route: GET /api/bookings/:id
        else if (req.url.startsWith('/api/bookings/') && req.method == 'GET') {
            const urlParts = req.url.split('/');
            const bookingId = urlParts[urlParts.length - 1];
            try {
                const booking = await getBookingById(bookingId);
                if (!booking) {
                    res.writeHead(404, corsHeaders);
                    res.end(JSON.stringify({ success: false, error: "Booking not found" }));
                    return;
                }
                res.writeHead(200, corsHeaders);
                res.end(JSON.stringify({
                    success: true,
                    data: booking
                }));
            } catch (error) {
                console.error("Error fetching single booking:", error.message);
                res.writeHead(450, corsHeaders); // using 450/400 is fine
                res.end(JSON.stringify({ success: false, error: error.message }));
            }
        }

        // Route: POST /api/bookings
        else if (req.url == '/api/bookings' && req.method == 'POST') {
            let body = '';
            req.on('data', chunk => {
                body += chunk.toString();
            });
            req.on('end', async () => {
                try {
                    if (!body) {
                        res.writeHead(400, corsHeaders);
                        res.end(JSON.stringify({ success: false, error: "Empty request payload body" }));
                        return;
                    }
                    const parsedData = JSON.parse(body);
                    const savedBooking = await createBooking(parsedData);
                    res.writeHead(201, corsHeaders);
                    res.end(JSON.stringify({
                        success: true,
                        message: "Booking successfully created!",
                        data: savedBooking
                    }));
                } catch (error) {
                    console.error("Error processing POST request for bookings:", error.message);
                    res.writeHead(400, corsHeaders);
                    res.end(JSON.stringify({
                        success: false,
                        error: error.message
                    }));
                }
            });
            return;
        }

        // Route: PATCH /api/bookings/:id
        else if (req.url.startsWith('/api/bookings/') && req.method == 'PATCH') {
            const urlParts = req.url.split('/');
            const bookingId = urlParts[urlParts.length - 1];

            let body = '';
            req.on('data', chunk => {
                body += chunk.toString();
            });
            req.on('end', async () => {
                try {
                    if (!body) {
                        res.writeHead(400, corsHeaders);
                        res.end(JSON.stringify({ success: false, error: "Empty request payload body" }));
                        return;
                    }
                    const parsedData = JSON.parse(body);
                    if (!parsedData.status) {
                        res.writeHead(400, corsHeaders);
                        res.end(JSON.stringify({ success: false, error: "Missing status field" }));
                        return;
                    }
                    const extraFields = {};
                    if (parsedData.date) extraFields.date = parsedData.date;
                    if (parsedData.time) extraFields.time = parsedData.time;
                    const updatedBooking = await updateBookingStatus(bookingId, parsedData.status, extraFields);
                    if (!updatedBooking) {
                        res.writeHead(404, corsHeaders);
                        res.end(JSON.stringify({ success: false, error: "Booking not found" }));
                        return;
                    }
                    res.writeHead(200, corsHeaders);
                    res.end(JSON.stringify({
                        success: true,
                        message: "Booking status successfully updated!",
                        data: updatedBooking
                    }));
                } catch (error) {
                    console.error("Error processing PATCH request for bookings:", error.message);
                    res.writeHead(400, corsHeaders);
                    res.end(JSON.stringify({
                        success: false,
                        error: error.message
                    }));
                }
            });
            return;
        }

        else {
            res.writeHead(404, corsHeaders);
            res.end(JSON.stringify({ success: false, error: "Route not found" }));
        }
    }
)

server.listen(PORT, () => {
    console.log(`Server is running at http://localhost:${PORT}`);
});