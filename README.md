# UH Sugar Land Student Center Web App

A small full-stack web app for the University of Houston at Sugar Land Student Center, built for **CIS 2336 (Fall 2026)**.
Visitors can read the FAQ and reserve rooms; a Node/Express back-end validates bookings, prevents double-booking, and
stores them in memory in a JavaScript object.

**Author:** Jacobe Chester - [jccheste@cougarnet.uh.edu](mailto:jccheste@cougarnet.uh.edu)

## Features

- **Home page** with a JavaScript-generated navigation menu (collapsible on phones), a remote campus image, an embedded OpenStreetMap map, and a Developer Contact section
- **FAQ page** with 5 collapsible questions
- **Room booking page** for 5 rooms: loads rooms from the API, validates each field in the browser with inline, accessible error messages, shows which times are already booked for the chosen room and date, submits with `fetch`, shows a confirmation or decline, and lists current bookings (filterable by room)
- **Reference page** disclosing the AI tool and prompts used
- **REST API** (Express) with input validation, conflict detection, and consistent JSON errors
- **Automated tests** for the API using Node's built-in test runner (no extra packages)

## Project structure

```text
project-folder/
├── frontend/
│   ├── index.html          Homepage (dynamic menu, map, developer contact)
│   ├── FAQ.html            Collapsible FAQ
│   ├── roombooking.html    Booking form + bookings table
│   ├── reference.html      AI prompts / references
│   ├── script.js           Menu, FAQ accordion, booking page logic
│   └── style.css
├── backend/
│   ├── app.js              Express server + API routes + validation
│   ├── rooms.js            Catalog of the 5 bookable rooms
│   └── tests/api.test.js   Automated API tests
├── package.json
└── README.md
```

## Getting started

**Requirements:** [Node.js](https://nodejs.org/) 18 or newer (developed on Node 22).

In VS Code, open a terminal in the project root (the folder containing `frontend` and `backend`) and run:

```bash
npm install
npm start
```

Then open <http://localhost:8080> in a browser. To use a different port: `PORT=3000 npm start`
(on Windows PowerShell: `$env:PORT=3000; npm start`).

Run the tests:

```bash
npm test
```

## Back-end overview

`backend/app.js` does two jobs:

1. **Serves the front-end** from the `frontend/` folder with `express.static`.
2. **Provides a JSON API** under `/api`.

Bookings are stored in a plain JavaScript object in memory, as the project specifies: the keys are room ids and each value is that room's array of bookings (`{ "study-a": [...], "study-b": [...], ... }`). **Data is lost when the server restarts.**
The rooms are defined once in `backend/rooms.js` and are used by both the API and the validation logic.

### API reference

All request and response bodies are JSON. Errors always look like `{ "error": "...", "details": ["..."] }`
(`details` is optional).

| Method | Path | Description | Success |
| ------ | ---- | ----------- | ------- |
| GET | `/api/rooms` | List the 5 rooms | `200` |
| GET | `/api/bookings` | List bookings, sorted by date then start time. Optional filters: `?room=<roomId>`, `?date=YYYY-MM-DD` | `200` |
| GET | `/api/bookings/:id` | Get one booking | `200` (`404` if not found) |
| POST | `/api/bookings` | Create a booking | `201` + `Location` header |

#### Rooms

| id | Name | Capacity |
| -- | ---- | -------- |
| `study-a` | Study Room A | 6 |
| `study-b` | Study Room B | 6 |
| `conference` | Conference Room | 14 |
| `collab` | Collaboration Lounge | 10 |
| `multi` | Multipurpose Room | 40 |

#### `POST /api/bookings`

Request body:

| Field | Type | Required | Rules |
| ----- | ---- | -------- | ----- |
| `roomId` | string | yes | Must be one of the room ids above |
| `name` | string | yes | Max 80 characters |
| `email` | string | yes | Must look like an email address (stored lower-case) |
| `date` | string | yes | Real calendar date, `YYYY-MM-DD`, not in the past |
| `startTime` | string | yes | `HH:MM`, 24-hour, not before 08:00 |
| `endTime` | string | yes | `HH:MM`, 24-hour, after `startTime`, not after 22:00 |
| `attendees` | integer | no | At least 1, and no more than the room's capacity |
| `purpose` | string | no | Max 200 characters |

Example:

```bash
curl -X POST http://localhost:8080/api/bookings \
  -H "Content-Type: application/json" \
  -d '{"roomId":"conference","name":"Jacobe Chester","email":"jccheste@cougarnet.uh.edu",
       "date":"2026-12-12","startTime":"13:00","endTime":"14:30","attendees":8,"purpose":"Demo"}'
```

`201 Created`:

```json
{
  "id": 1,
  "roomId": "conference",
  "name": "Jacobe Chester",
  "email": "jccheste@cougarnet.uh.edu",
  "date": "2026-12-12",
  "startTime": "13:00",
  "endTime": "14:30",
  "attendees": 8,
  "purpose": "Demo",
  "roomName": "Conference Room",
  "createdAt": "2026-12-05T09:48:56.671Z"
}
```

Error responses:

| Status | When | Example |
| ------ | ---- | ------- |
| `400` | Validation failed, malformed JSON, or bad query parameter | `{"error":"Validation failed.","details":["endTime must be after startTime."]}` |
| `404` | Unknown booking id or unknown `/api/...` path | `{"error":"Booking 999 not found."}` |
| `409` | The room is already booked for an overlapping time | `{"error":"Time slot unavailable.","details":["Conference Room is already booked 13:00-14:30 on 2026-12-12."]}` |
| `413` | Request body larger than 10 KB | `{"error":"Request body too large."}` |
| `500` | Unexpected server error | `{"error":"Internal server error."}` |

### Design decisions

- **Server-side validation is the source of truth.** The form validates in the browser for fast feedback, but the API re-checks everything so it is safe to call directly.
- **Storage by room:** keying the object by room id makes the conflict check look only at the requested room's bookings.
- **Overlap rule:** two bookings in the same room on the same date conflict when `newStart < existingEnd && newEnd > existingStart`. Back-to-back bookings (one ends at 11:00, next starts at 11:00) are allowed.
- **Privacy:** the creator's email is returned only in the `POST` response. The `GET` endpoints omit it because the bookings table is visible to every visitor.
- **Safe rendering:** the front-end uses `textContent` (not `innerHTML`) for user-supplied data to prevent XSS.
- **Testable app:** `app.js` only calls `listen()` when run directly and exports `app`, so the tests start it on a random free port.

### Known limitations

- In-memory storage: bookings vanish on restart and are not shared between multiple server processes.
- No authentication, and no way to edit or cancel a booking (out of scope for this assignment).
- "Today" and the past-date check use the server's local time zone.

## Testing

`npm test` runs `backend/tests/api.test.js` (13 tests) covering: listing rooms, creating bookings, trimming/normalizing input,
every validation rule, overlap detection (including allowed adjacent/other-room/other-day cases), filtering and sorting,
404 handling, malformed JSON, and email privacy.

Front-end checks: the form was also exercised in a headless browser (empty submit, valid booking, overlapping booking, over-capacity, FAQ toggle, mobile menu).

Manual check: start the server, open <http://localhost:8080/roombooking.html>, book a room, then try booking an
overlapping time to see the conflict message.

## Use of AI

This project was developed with assistance from Claude (Anthropic). See the **Reference** page in the app for the prompts used.
