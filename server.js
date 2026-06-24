import http from 'http';
import { isValidObjectId } from 'mongoose';
import connectDB from './config/db.js';
import getAllTreatments from './routes/treatments.js';
import { getAllBookings, getBookedSlots, createBooking, updateBookingStatus, getBookingById } from './routes/bookings.js';
import dotenv from 'dotenv';
import Treatment from './models/Treatment.js';
import { loginUser, registerUser } from './routes/auth.js';
import { requireAuth, isAuthError, sendUnauthorized } from './auth/requireAuth.js';
import { toClientError } from './utils/errorResponse.js';
import { checkRateLimit, getClientIp } from './auth/rateLimit.js';
import { validate, bookingCreateSchema, bookingPatchSchema, treatmentCreateSchema } from './validation/schemas.js';

// Reject and respond when an IP exceeds the limit; returns true if blocked.
const rateLimited = (req, res, headers, bucket, opts) => {
    const { allowed, retryAfter } = checkRateLimit(`${bucket}:${getClientIp(req)}`, opts);
    if (!allowed) {
        res.writeHead(429, { ...headers, 'Retry-After': String(retryAfter) });
        res.end(JSON.stringify({ success: false, error: 'Too many attempts. Please try again later.' }));
        return true;
    }
    return false;
};

// Auth throttles: 5 logins / 15 min, 10 register attempts / 15 min, per IP.
const LOGIN_LIMIT = { limit: 5, windowMs: 15 * 60 * 1000 };
const REGISTER_LIMIT = { limit: 10, windowMs: 15 * 60 * 1000 };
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
            'Access-Control-Allow-Methods': 'POST, GET, OPTIONS, PATCH, DELETE',
            'Access-Control-Allow-Headers': 'Content-Type, Authorization'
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

        // Route: POST /api/auth/login  (public — issues an admin JWT)
        if (req.url === '/api/auth/login' && req.method === 'POST') {
            if (rateLimited(req, res, corsHeaders, 'login', LOGIN_LIMIT)) return;
            let body = '';
            req.on('data', chunk => { body += chunk.toString(); });
            req.on('end', async () => {
                try {
                    if (!body) {
                        res.writeHead(400, corsHeaders);
                        res.end(JSON.stringify({ success: false, error: "Empty request payload body" }));
                        return;
                    }
                    const { email, password } = JSON.parse(body);
                    const { token, user } = await loginUser({ email, password });
                    res.writeHead(200, corsHeaders);
                    res.end(JSON.stringify({ success: true, token, user }));
                } catch (error) {
                    // ClientError → its own status/message (e.g. 401 invalid creds);
                    // anything unexpected collapses to a generic 500.
                    console.error("Error processing login:", error.message);
                    const { status, message } = toClientError(error, 500);
                    res.writeHead(status, corsHeaders);
                    res.end(JSON.stringify({ success: false, error: message }));
                }
            });
            return;
        }

        // Route: POST /api/auth/register  (hidden — gated by ADMIN_SETUP_KEY, not linked in the UI)
        if (req.url === '/api/auth/register' && req.method === 'POST') {
            if (rateLimited(req, res, corsHeaders, 'register', REGISTER_LIMIT)) return;
            let body = '';
            req.on('data', chunk => { body += chunk.toString(); });
            req.on('end', async () => {
                try {
                    if (!body) {
                        res.writeHead(400, corsHeaders);
                        res.end(JSON.stringify({ success: false, error: "Empty request payload body" }));
                        return;
                    }
                    const { email, password, setupKey } = JSON.parse(body);
                    const { user } = await registerUser({ email, password, setupKey });
                    res.writeHead(201, corsHeaders);
                    res.end(JSON.stringify({ success: true, message: 'Admin account created', user }));
                } catch (error) {
                    // ClientError carries the right status (403 gate, 409 dup, 400 invalid);
                    // unexpected errors collapse to a generic 500.
                    console.error("Error processing registration:", error.message);
                    const { status, message } = toClientError(error, 500);
                    res.writeHead(status, corsHeaders);
                    res.end(JSON.stringify({ success: false, error: message }));
                }
            });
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

        // Route: POST /api/treatments  (admin only)
        else if (req.url == '/api/treatments' && req.method == 'POST') {
            try { requireAuth(req); } catch (err) {
                if (isAuthError(err)) { sendUnauthorized(res, corsHeaders, err.message); return; }
                throw err;
            }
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
                        res.writeHead(400, corsHeaders);
                        res.end(JSON.stringify({ success: false, error: "Empty request payload body" }));
                        return;
                    }

                    // Parse + validate (unknown keys are stripped → no mass assignment)
                    const data = validate(treatmentCreateSchema, JSON.parse(body));

                    const newTreatment = new Treatment(data);

                    // Save to MongoDB
                    const savedTreatment = await newTreatment.save();

                    // 5. Respond back to the React client with a 201 Created status code
                    res.writeHead(201, corsHeaders);
                    res.end(JSON.stringify({
                        success: true,
                        message: "Treatment successfully created!",
                        data: savedTreatment
                    }));

                } catch (error) {
                    console.error("Error processing POST request for treatments:", error.message);
                    const { status, message } = toClientError(error, 400);
                    res.writeHead(status, corsHeaders);
                    res.end(JSON.stringify({ success: false, error: message }));
                }
            });
            return;
        }

        // Route: DELETE /api/treatments/:id  (admin only)
        else if (req.url.startsWith('/api/treatments/') && req.method == 'DELETE') {
            try { requireAuth(req); } catch (err) {
                if (isAuthError(err)) { sendUnauthorized(res, corsHeaders, err.message); return; }
                throw err;
            }
            const urlParts = req.url.split('/');
            const treatmentId = urlParts[urlParts.length - 1];
            if (!isValidObjectId(treatmentId)) {
                res.writeHead(400, corsHeaders);
                res.end(JSON.stringify({ success: false, error: "Invalid treatment ID" }));
                return;
            }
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
                const { status, message } = toClientError(error, 500);
                res.writeHead(status, corsHeaders);
                res.end(JSON.stringify({ success: false, error: message }));
            }
        }

        // Route: GET /api/bookings  (admin only — exposes customer PII)
        else if (req.url == '/api/bookings' && req.method == 'GET') {
            try {
                try { requireAuth(req); } catch (err) {
                    if (isAuthError(err)) { sendUnauthorized(res, corsHeaders, err.message); return; }
                    throw err;
                }
                const bookingData = await getAllBookings();
                res.writeHead(200, corsHeaders);
                res.end(JSON.stringify({
                    success: true,
                    data: bookingData
                }));
            } catch (error) {
                console.error("Error fetching bookings:", error.message);
                const { status, message } = toClientError(error, 500);
                res.writeHead(status, corsHeaders);
                res.end(JSON.stringify({ success: false, error: message }));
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
                const { status, message } = toClientError(error, 500);
                res.writeHead(status, corsHeaders);
                res.end(JSON.stringify({ success: false, error: message }));
            }
        }

        // Route: GET /api/bookings/:id  (admin only — exposes customer PII)
        else if (req.url.startsWith('/api/bookings/') && req.method == 'GET') {
            try { requireAuth(req); } catch (err) {
                if (isAuthError(err)) { sendUnauthorized(res, corsHeaders, err.message); return; }
                throw err;
            }
            const urlParts = req.url.split('/');
            const bookingId = urlParts[urlParts.length - 1];
            if (!isValidObjectId(bookingId)) {
                res.writeHead(400, corsHeaders);
                res.end(JSON.stringify({ success: false, error: "Invalid booking ID" }));
                return;
            }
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
                const { status, message } = toClientError(error, 500);
                res.writeHead(status, corsHeaders);
                res.end(JSON.stringify({ success: false, error: message }));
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
                    const data = validate(bookingCreateSchema, JSON.parse(body));
                    const savedBooking = await createBooking(data);
                    res.writeHead(201, corsHeaders);
                    res.end(JSON.stringify({
                        success: true,
                        message: "Booking successfully created!",
                        data: savedBooking
                    }));
                } catch (error) {
                    console.error("Error processing POST request for bookings:", error.message);
                    const { status, message } = toClientError(error, 400);
                    res.writeHead(status, corsHeaders);
                    res.end(JSON.stringify({ success: false, error: message }));
                }
            });
            return;
        }

        // Route: PATCH /api/bookings/:id  (admin only)
        else if (req.url.startsWith('/api/bookings/') && req.method == 'PATCH') {
            try { requireAuth(req); } catch (err) {
                if (isAuthError(err)) { sendUnauthorized(res, corsHeaders, err.message); return; }
                throw err;
            }
            const urlParts = req.url.split('/');
            const bookingId = urlParts[urlParts.length - 1];
            if (!isValidObjectId(bookingId)) {
                res.writeHead(400, corsHeaders);
                res.end(JSON.stringify({ success: false, error: "Invalid booking ID" }));
                return;
            }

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
                    const { status: newStatus, date, time } = validate(bookingPatchSchema, JSON.parse(body));
                    const extraFields = {};
                    if (date) extraFields.date = date;
                    if (time) extraFields.time = time;
                    const updatedBooking = await updateBookingStatus(bookingId, newStatus, extraFields);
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
                    const { status, message } = toClientError(error, 400);
                    res.writeHead(status, corsHeaders);
                    res.end(JSON.stringify({ success: false, error: message }));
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