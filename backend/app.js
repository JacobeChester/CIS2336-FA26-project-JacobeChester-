/**
 * UH Sugar Land Student Center - back-end (CIS 2336, FA26)
 * Author: Jacobe Chester
 *
 * Express server that:
 *   1. serves the static front-end from /frontend
 *   2. exposes a small JSON API for room bookings
 *        GET  /api/rooms
 *        GET  /api/bookings        (optional ?room=<roomId>&date=YYYY-MM-DD)
 *        GET  /api/bookings/:id
 *        POST /api/bookings
 *
 * Bookings are kept in memory in a JavaScript object (one array per room) as the project requires, so they
 * reset whenever the server restarts.
 */
const express = require('express');
const path = require('path');
const rooms = require('./rooms');

const app = express();
const PORT = process.env.PORT || 8080;

// ---------------------------------------------------------------------------
// In-memory storage
// ---------------------------------------------------------------------------
// A JavaScript object keyed by room id; each value is that room's array of bookings.
//   { 'study-a': [ {id, ...}, ... ], 'study-b': [], ... }
const bookings = {};
rooms.forEach((r) => { bookings[r.id] = []; });
let nextId = 1;

/** Flat list of every booking across all rooms. */
const allBookings = () => Object.values(bookings).flat();

/** Empty the store (used by the tests). */
function resetBookings() {
  rooms.forEach((r) => { bookings[r.id] = []; });
  nextId = 1;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const OPEN_TIME = '08:00';   // rooms open 8 AM
const CLOSE_TIME = '22:00';  // and close 10 PM
const MAX_NAME = 80;
const MAX_PURPOSE = 200;

/** "HH:MM" -> minutes since midnight. */
function toMinutes(t) {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
}

/** True when YYYY-MM-DD is a real calendar date (rejects 2026-02-31). */
function isRealDate(str) {
  if (!DATE_RE.test(str)) return false;
  const [y, m, d] = str.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/** Today's date as YYYY-MM-DD in the server's local time zone. */
function todayLocal() {
  const n = new Date();
  const mm = String(n.getMonth() + 1).padStart(2, '0');
  const dd = String(n.getDate()).padStart(2, '0');
  return `${n.getFullYear()}-${mm}-${dd}`;
}

/** Public view of a booking: the email address is only returned to the person who just created it. */
function toPublic(b) {
  const { email, ...rest } = b; // eslint-disable-line no-unused-vars
  return rest;
}

/** Two bookings in the same room on the same date overlap if their ranges intersect. */
function findConflict(roomId, date, start, end) {
  const s = toMinutes(start);
  const e = toMinutes(end);
  return bookings[roomId].find(
    (b) => b.date === date && s < toMinutes(b.endTime) && e > toMinutes(b.startTime)
  );
}

/**
 * Validate and normalise a booking request body.
 * Returns { errors: string[], value?: object }.
 */
function validateBooking(body) {
  const errors = [];
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { errors: ['Request body must be a JSON object.'] };
  }

  const str = (v) => (typeof v === 'string' ? v.trim() : '');
  const roomId = str(body.roomId);
  const name = str(body.name);
  const email = str(body.email).toLowerCase();
  const date = str(body.date);
  const startTime = str(body.startTime);
  const endTime = str(body.endTime);
  const purpose = str(body.purpose);
  const attendeesRaw = body.attendees;

  const room = rooms.find((r) => r.id === roomId);
  if (!roomId) errors.push('roomId is required.');
  else if (!room) errors.push(`roomId "${roomId}" is not a valid room.`);

  if (!name) errors.push('name is required.');
  else if (name.length > MAX_NAME) errors.push(`name must be at most ${MAX_NAME} characters.`);

  if (!email) errors.push('email is required.');
  else if (!EMAIL_RE.test(email)) errors.push('email is not a valid email address.');

  if (!date) errors.push('date is required.');
  else if (!isRealDate(date)) errors.push('date must be a real date in YYYY-MM-DD format.');
  else if (date < todayLocal()) errors.push('date cannot be in the past.');

  let timesOk = true;
  if (!TIME_RE.test(startTime)) { errors.push('startTime is required in HH:MM (24-hour) format.'); timesOk = false; }
  if (!TIME_RE.test(endTime)) { errors.push('endTime is required in HH:MM (24-hour) format.'); timesOk = false; }
  if (timesOk) {
    if (toMinutes(endTime) <= toMinutes(startTime)) {
      errors.push('endTime must be after startTime.');
    } else if (toMinutes(startTime) < toMinutes(OPEN_TIME) || toMinutes(endTime) > toMinutes(CLOSE_TIME)) {
      errors.push(`Bookings must fall between ${OPEN_TIME} and ${CLOSE_TIME}.`);
    }
  }

  // attendees is optional, but if present it must be a whole number within the room's capacity.
  let attendees = null;
  if (attendeesRaw !== undefined && attendeesRaw !== null && attendeesRaw !== '') {
    attendees = Number(attendeesRaw);
    if (!Number.isInteger(attendees) || attendees < 1) {
      errors.push('attendees must be a whole number of at least 1.');
    } else if (room && attendees > room.capacity) {
      errors.push(`${room.name} holds at most ${room.capacity} people.`);
    }
  }

  if (purpose.length > MAX_PURPOSE) errors.push(`purpose must be at most ${MAX_PURPOSE} characters.`);

  if (errors.length) return { errors };
  return { errors, value: { roomId, name, email, date, startTime, endTime, attendees, purpose } };
}

// ---------------------------------------------------------------------------
// Middleware
// ---------------------------------------------------------------------------
app.use(express.json({ limit: '10kb' }));
app.use(express.static(path.join(__dirname, '..', 'frontend')));

// ---------------------------------------------------------------------------
// API routes
// ---------------------------------------------------------------------------

// List the bookable rooms.
app.get('/api/rooms', (req, res) => {
  res.json(rooms);
});

// List bookings, optionally filtered by room and/or date. Sorted by date, then start time.
app.get('/api/bookings', (req, res) => {
  const { room, date } = req.query;
  if (room !== undefined && !rooms.some((r) => r.id === room)) {
    return res.status(400).json({ error: 'Invalid query.', details: [`room "${room}" is not a valid room.`] });
  }
  if (date !== undefined && !isRealDate(String(date))) {
    return res.status(400).json({ error: 'Invalid query.', details: ['date must be a real date in YYYY-MM-DD format.'] });
  }
  const result = allBookings()
    .filter((b) => (room === undefined || b.roomId === room) && (date === undefined || b.date === date))
    .sort((a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime))
    .map(toPublic);
  res.json(result);
});

// Fetch one booking by id.
app.get('/api/bookings/:id', (req, res) => {
  const id = Number(req.params.id);
  const booking = allBookings().find((b) => b.id === id);
  if (!booking) return res.status(404).json({ error: `Booking ${req.params.id} not found.` });
  res.json(toPublic(booking));
});

// Create a booking.
app.post('/api/bookings', (req, res) => {
  const { errors, value } = validateBooking(req.body);
  if (errors.length) {
    return res.status(400).json({ error: 'Validation failed.', details: errors });
  }

  const conflict = findConflict(value.roomId, value.date, value.startTime, value.endTime);
  if (conflict) {
    const room = rooms.find((r) => r.id === value.roomId);
    return res.status(409).json({
      error: 'Time slot unavailable.',
      details: [`${room.name} is already booked ${conflict.startTime}-${conflict.endTime} on ${conflict.date}.`]
    });
  }

  const booking = {
    id: nextId++,
    ...value,
    roomName: rooms.find((r) => r.id === value.roomId).name,
    createdAt: new Date().toISOString()
  };
  bookings[booking.roomId].push(booking);
  res.status(201).location(`/api/bookings/${booking.id}`).json(booking);
});

// Unknown /api paths -> JSON 404 (instead of Express' default HTML page).
app.use('/api', (req, res) => {
  res.status(404).json({ error: `No such API endpoint: ${req.method} ${req.originalUrl}` });
});

// Malformed JSON and any other thrown error.
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Malformed JSON in request body.' });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Request body too large.' });
  }
  console.error(err);
  res.status(500).json({ error: 'Internal server error.' });
});

// ---------------------------------------------------------------------------
// Start the server (only when run directly, so tests can import `app`).
// ---------------------------------------------------------------------------
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`UH Sugar Land Student Center running at http://localhost:${PORT}`);
  });
}

module.exports = { app, bookings, resetBookings };
