/* Entry point for the advanced full-stack DSA project. */
'use strict';

const { createServer } = require('./src/app');
const store = require('./src/store');

const PORT = Number(process.env.PORT) || 3001;

createServer().listen(PORT, () => {
    console.log(`Advanced Bus Reservation running at http://localhost:${PORT}`);
    console.log('Buses: ' + store.getState().buses.map((b) => `${b.id} (${b.capacity} seats)`).join(', '));
    console.log('Data: ' + store.DATA_FILE);
    console.log('Live updates: GET /api/events (Server-Sent Events)');
});
