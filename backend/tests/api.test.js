// Run with: npm test   (uses Node's built-in test runner, no extra packages)
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { app, bookings } = require('../app');

let server;
let base;

// A date that is always in the future so the "no past dates" rule never trips the tests.
function futureDate(daysAhead = 30) {
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const valid = () => ({
  roomId: 'study-a',
  name: 'Jacobe Chester',
  email: 'jccheste@cougarnet.uh.edu',
  date: futureDate(),
  startTime: '10:00',
  endTime: '11:00',
  attendees: 4,
  purpose: 'Group project meeting'
});

const post = (body, raw) =>
  fetch(`${base}/api/bookings`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: raw !== undefined ? raw : JSON.stringify(body)
  });

before(async () => {
  await new Promise((resolve) => { server = app.listen(0, resolve); });
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());
beforeEach(() => { bookings.length = 0; });

test('GET /api/rooms returns the 5 rooms', async () => {
  const res = await fetch(`${base}/api/rooms`);
  assert.equal(res.status, 200);
  const rooms = await res.json();
  assert.equal(rooms.length, 5);
  assert.ok(rooms.every((r) => r.id && r.name && r.capacity > 0));
});

test('GET /api/bookings starts empty', async () => {
  const res = await fetch(`${base}/api/bookings`);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), []);
});

test('POST creates a booking (201) and GET returns it', async () => {
  const res = await post(valid());
  assert.equal(res.status, 201);
  const created = await res.json();
  assert.equal(created.id, 1);
  assert.equal(created.roomName, 'Study Room A');
  assert.match(res.headers.get('location'), /\/api\/bookings\/1$/);

  const list = await (await fetch(`${base}/api/bookings`)).json();
  assert.equal(list.length, 1);
  const one = await fetch(`${base}/api/bookings/${created.id}`);
  assert.equal(one.status, 200);
});

test('POST trims input and lowercases email', async () => {
  const res = await post({ ...valid(), name: '  Jacobe  ', email: 'JC@Cougarnet.UH.edu ' });
  const b = await res.json();
  assert.equal(b.name, 'Jacobe');
  assert.equal(b.email, 'jc@cougarnet.uh.edu');
});

test('POST rejects missing required fields', async () => {
  const res = await post({});
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.ok(body.details.length >= 5);
});

test('POST rejects unknown room, bad email, bad date, past date', async () => {
  for (const [patch, text] of [
    [{ roomId: 'nope' }, /not a valid room/],
    [{ email: 'not-an-email' }, /email/],
    [{ date: '2026-02-31' }, /real date/],
    [{ date: '2000-01-01' }, /past/]
  ]) {
    const res = await post({ ...valid(), ...patch });
    assert.equal(res.status, 400, JSON.stringify(patch));
    assert.match((await res.json()).details.join(' '), text);
  }
});

test('POST rejects bad times: end before start, outside hours, bad format', async () => {
  for (const patch of [
    { startTime: '12:00', endTime: '11:00' },
    { startTime: '12:00', endTime: '12:00' },
    { startTime: '06:00', endTime: '07:00' },
    { startTime: '21:00', endTime: '23:00' },
    { startTime: '9am', endTime: '10am' }
  ]) {
    const res = await post({ ...valid(), ...patch });
    assert.equal(res.status, 400, JSON.stringify(patch));
  }
});

test('POST rejects attendees over room capacity or non-integer', async () => {
  assert.equal((await post({ ...valid(), attendees: 99 })).status, 400);
  assert.equal((await post({ ...valid(), attendees: 0 })).status, 400);
  assert.equal((await post({ ...valid(), attendees: 2.5 })).status, 400);
});

test('POST rejects overlapping bookings (409) but allows adjacent / other room / other day', async () => {
  assert.equal((await post(valid())).status, 201);                                            // 10-11
  assert.equal((await post({ ...valid(), startTime: '10:30', endTime: '11:30' })).status, 409); // overlap
  assert.equal((await post({ ...valid(), startTime: '09:00', endTime: '10:30' })).status, 409); // overlap
  assert.equal((await post({ ...valid(), startTime: '11:00', endTime: '12:00' })).status, 201); // adjacent ok
  assert.equal((await post({ ...valid(), roomId: 'study-b' })).status, 201);                 // other room ok
  assert.equal((await post({ ...valid(), date: futureDate(31) })).status, 201);              // other day ok
});

test('POST with malformed JSON returns 400 JSON error', async () => {
  const res = await post(null, '{ bad json');
  assert.equal(res.status, 400);
  assert.match((await res.json()).error, /Malformed JSON/);
});

test('GET /api/bookings filters by room and date, sorted by time', async () => {
  await post({ ...valid(), startTime: '14:00', endTime: '15:00' });
  await post({ ...valid(), startTime: '09:00', endTime: '10:00' });
  await post({ ...valid(), roomId: 'conference' });
  const byRoom = await (await fetch(`${base}/api/bookings?room=study-a`)).json();
  assert.deepEqual(byRoom.map((b) => b.startTime), ['09:00', '14:00']);
  const byDate = await (await fetch(`${base}/api/bookings?date=${futureDate(99)}`)).json();
  assert.equal(byDate.length, 0);
  assert.equal((await fetch(`${base}/api/bookings?room=bogus`)).status, 400);
  assert.equal((await fetch(`${base}/api/bookings?date=bogus`)).status, 400);
});

test('GET /api/bookings/:id returns 404 for unknown id; unknown API path returns JSON 404', async () => {
  assert.equal((await fetch(`${base}/api/bookings/999`)).status, 404);
  const res = await fetch(`${base}/api/nothing`);
  assert.equal(res.status, 404);
  assert.ok((await res.json()).error);
});

test('GET endpoints do not expose email addresses', async () => {
  const created = await (await post(valid())).json();
  assert.ok(created.email);                                   // creator sees their own email
  const list = await (await fetch(`${base}/api/bookings`)).json();
  assert.equal(list[0].email, undefined);
  const one = await (await fetch(`${base}/api/bookings/${created.id}`)).json();
  assert.equal(one.email, undefined);
});
