/* Shared script for every page of the UH Sugar Land Student Center site. */

// ---------------------------------------------------------------------------
// 1. Dynamic navigation menu (built from data, same menu on every page)
// ---------------------------------------------------------------------------
const MENU = [
  { label: 'Home', href: 'index.html' },
  { label: 'FAQ', href: 'FAQ.html' },
  { label: 'Room Booking', href: 'roombooking.html' },
  { label: 'Reference', href: 'reference.html' }
];

function buildMenu() {
  const nav = document.getElementById('main-nav');
  if (!nav) return;
  const current = location.pathname.split('/').pop() || 'index.html';
  const ul = document.createElement('ul');
  MENU.forEach((item) => {
    const li = document.createElement('li');
    const a = document.createElement('a');
    a.href = item.href;
    a.textContent = item.label;
    if (item.href.toLowerCase() === current.toLowerCase()) {
      a.classList.add('active');
      a.setAttribute('aria-current', 'page');
    }
    li.appendChild(a);
    ul.appendChild(li);
  });
  ul.id = 'menu-list';

  // Hamburger-style toggle shown on narrow screens (CSS hides it on wide ones).
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'menu-toggle';
  toggle.textContent = 'Menu';
  toggle.setAttribute('aria-expanded', 'false');
  toggle.setAttribute('aria-controls', 'menu-list');
  toggle.addEventListener('click', () => {
    const open = ul.classList.toggle('open');
    toggle.setAttribute('aria-expanded', String(open));
  });

  nav.append(toggle, ul);
}

// ---------------------------------------------------------------------------
// 2. FAQ accordion
// ---------------------------------------------------------------------------
function setupFaq() {
  document.querySelectorAll('.faq-question').forEach((btn) => {
    btn.addEventListener('click', () => {
      const answer = document.getElementById(btn.getAttribute('aria-controls'));
      const open = btn.getAttribute('aria-expanded') === 'true';
      btn.setAttribute('aria-expanded', String(!open));
      answer.hidden = open;
    });
  });
}

// ---------------------------------------------------------------------------
// 3. Room booking page (talks to the Express API)
// ---------------------------------------------------------------------------
const $ = (id) => document.getElementById(id);
let ROOMS = [];

function showMessage(kind, title, details) {
  const box = $('message');
  box.className = `msg ${kind}`;
  box.textContent = '';
  const strong = document.createElement('strong');
  strong.textContent = title;
  box.appendChild(strong);
  if (details && details.length) {
    const ul = document.createElement('ul');
    details.forEach((d) => { const li = document.createElement('li'); li.textContent = d; ul.appendChild(li); });
    box.appendChild(ul);
  }
  box.hidden = false;
  box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function formatTime(t) {
  const [h, m] = t.split(':').map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

async function loadRooms() {
  const res = await fetch('/api/rooms');
  ROOMS = await res.json();

  const select = $('roomId');
  const filter = $('filterRoom');
  const grid = $('room-grid');
  ROOMS.forEach((r) => {
    select.add(new Option(`${r.name} (up to ${r.capacity})`, r.id));
    filter.add(new Option(r.name, r.id));

    const card = document.createElement('div');
    card.className = 'room-card';
    const h = document.createElement('h3'); h.textContent = r.name;
    const p = document.createElement('p'); p.textContent = `Capacity ${r.capacity} \u2022 ${r.features.join(', ')}`;
    card.append(h, p);
    grid.appendChild(card);
  });
}

async function loadBookings() {
  const room = $('filterRoom').value;
  const res = await fetch('/api/bookings' + (room ? `?room=${encodeURIComponent(room)}` : ''));
  const list = await res.json();
  const body = $('bookings-body');
  body.textContent = '';
  $('no-bookings').hidden = list.length > 0;
  list.forEach((b) => {
    const tr = document.createElement('tr');
    [b.roomName, b.date, `${formatTime(b.startTime)} \u2013 ${formatTime(b.endTime)}`, b.name, b.purpose || '\u2014'].forEach((v) => {
      const td = document.createElement('td'); td.textContent = v; tr.appendChild(td);
    });
    body.appendChild(tr);
  });
}


// ---- Client-side validation (mirrors the server rules; the server still re-checks everything) ----
const OPEN = '08:00';
const CLOSE = '22:00';
const mins = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const todayStr = () => {
  const n = new Date();
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`;
};

/** Returns an error message for one field, or '' if it is valid. */
function fieldError(id) {
  const v = $(id).value.trim();
  switch (id) {
    case 'roomId': return v ? '' : 'Please choose a room.';
    case 'name':
      if (!v) return 'Please enter your name.';
      return v.length < 2 ? 'Name must be at least 2 characters.' : '';
    case 'email':
      if (!v) return 'Please enter your email address.';
      return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? '' : 'Enter a valid email address, e.g. name@cougarnet.uh.edu.';
    case 'date':
      if (!v) return 'Please choose a date.';
      return v < todayStr() ? 'The date cannot be in the past.' : '';
    case 'startTime':
      if (!v) return 'Please choose a start time.';
      return (mins(v) < mins(OPEN) || mins(v) >= mins(CLOSE)) ? `Start time must be between 8:00 AM and 10:00 PM.` : '';
    case 'endTime': {
      if (!v) return 'Please choose an end time.';
      if (mins(v) > mins(CLOSE) || mins(v) < mins(OPEN)) return 'End time must be between 8:00 AM and 10:00 PM.';
      const s = $('startTime').value;
      return s && mins(v) <= mins(s) ? 'End time must be after the start time.' : '';
    }
    case 'attendees': {
      if (!v) return '';
      const n = Number(v);
      if (!Number.isInteger(n) || n < 1) return 'Attendees must be a whole number of at least 1.';
      const room = ROOMS.find((r) => r.id === $('roomId').value);
      return room && n > room.capacity ? `${room.name} holds at most ${room.capacity} people.` : '';
    }
    case 'purpose': return v.length > 200 ? 'Purpose must be 200 characters or fewer.' : '';
    default: return '';
  }
}

function showFieldError(id) {
  const msg = fieldError(id);
  const input = $(id);
  const slot = $(`err-${id}`);
  slot.textContent = msg;
  if (msg) {
    input.setAttribute('aria-invalid', 'true');
    input.setAttribute('aria-describedby', `err-${id}`);
  } else {
    input.removeAttribute('aria-invalid');
    input.removeAttribute('aria-describedby');
  }
  return msg;
}

const FIELD_IDS = ['roomId', 'name', 'email', 'date', 'startTime', 'endTime', 'attendees', 'purpose'];

/** Validate every field; focus the first invalid one. Returns true when the form is valid. */
function validateForm() {
  let firstBad = null;
  FIELD_IDS.forEach((id) => { if (showFieldError(id) && !firstBad) firstBad = id; });
  if (firstBad) $(firstBad).focus();
  return !firstBad;
}

// ---- Live availability for the chosen room + date ----
async function updateAvailability() {
  const box = $('availability');
  const room = $('roomId').value;
  const date = $('date').value;
  if (!room || !date) { box.hidden = true; return; }
  try {
    const res = await fetch(`/api/bookings?room=${encodeURIComponent(room)}&date=${encodeURIComponent(date)}`);
    if (!res.ok) { box.hidden = true; return; }
    const list = await res.json();
    const roomName = ROOMS.find((r) => r.id === room).name;
    box.textContent = '';
    box.classList.toggle('free', list.length === 0);
    if (list.length === 0) {
      box.textContent = `${roomName} is free all day on ${date} (8:00 AM \u2013 10:00 PM).`;
    } else {
      box.append(`${roomName} is already booked on ${date} at:`);
      const ul = document.createElement('ul');
      list.forEach((b) => {
        const li = document.createElement('li');
        li.textContent = `${formatTime(b.startTime)} \u2013 ${formatTime(b.endTime)}`;
        ul.appendChild(li);
      });
      box.appendChild(ul);
    }
    box.hidden = false;
  } catch (err) {
    box.hidden = true;
  }
}

async function submitBooking(event) {
  event.preventDefault();
  $('message').hidden = true;
  if (!validateForm()) return;
  const btn = $('submit-btn');
  const payload = {
    roomId: $('roomId').value,
    name: $('name').value,
    email: $('email').value,
    date: $('date').value,
    startTime: $('startTime').value,
    endTime: $('endTime').value,
    attendees: $('attendees').value,
    purpose: $('purpose').value
  };
  btn.disabled = true;
  try {
    const res = await fetch('/api/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (res.ok) {
      showMessage('ok', `Booked ${data.roomName} on ${data.date}, ${formatTime(data.startTime)} \u2013 ${formatTime(data.endTime)}. Confirmation #${data.id}.`);
      $('booking-form').reset();
      FIELD_IDS.forEach((id) => { $(`err-${id}`).textContent = ''; $(id).removeAttribute('aria-invalid'); });
      $('availability').hidden = true;
      await loadBookings();
    } else {
      showMessage('error', data.error || 'Something went wrong.', data.details);
      if (res.status === 409) updateAvailability();
    }
  } catch (err) {
    showMessage('error', 'Could not reach the server. Is it running?');
  } finally {
    btn.disabled = false;
  }
}

async function setupBooking() {
  if (!$('booking-form')) return;
  const today = new Date();
  $('date').min = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  $('booking-form').addEventListener('submit', submitBooking);
  $('filterRoom').addEventListener('change', loadBookings);
  FIELD_IDS.forEach((id) => {
    $(id).addEventListener('blur', () => showFieldError(id));
    $(id).addEventListener('input', () => { if ($(id).hasAttribute('aria-invalid')) showFieldError(id); });
  });
  ['roomId', 'date'].forEach((id) => $(id).addEventListener('change', updateAvailability));
  $('endTime').addEventListener('change', () => { if ($('startTime').value) showFieldError('endTime'); });
  try {
    await loadRooms();
    await loadBookings();
  } catch (err) {
    showMessage('error', 'Could not load rooms from the server. Start it with "npm start" and open http://localhost:8080.');
  }
}

// ---------------------------------------------------------------------------
document.addEventListener('DOMContentLoaded', () => {
  buildMenu();
  setupFaq();
  setupBooking();
});
