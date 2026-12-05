// Static catalog of the rooms that can be booked at the Student Center.
// Kept in its own module so the front-end (via GET /api/rooms) and the
// booking validation both read from a single source of truth.
const rooms = [
  { id: 'study-a',    name: 'Study Room A',        capacity: 6,  features: ['Whiteboard', 'Wall display'] },
  { id: 'study-b',    name: 'Study Room B',        capacity: 6,  features: ['Whiteboard'] },
  { id: 'conference', name: 'Conference Room',     capacity: 14, features: ['Projector', 'Video conferencing'] },
  { id: 'collab',     name: 'Collaboration Lounge', capacity: 10, features: ['Movable seating', 'Wall display'] },
  { id: 'multi',      name: 'Multipurpose Room',   capacity: 40, features: ['Projector', 'Sound system', 'Stage area'] }
];

module.exports = rooms;
