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
  nav.appendChild(ul);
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

async function submitBooking(event) {
  event.preventDefault();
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
      await loadBookings();
    } else {
      showMessage('error', data.error || 'Something went wrong.', data.details);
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
