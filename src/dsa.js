/* ===========================================================================
   ADVANCED DSA MODULE — pure data-structure logic
   ---------------------------------------------------------------------------
   Each bus owns:
     - an ARRAY of seat records (linear search for the first free seat)
     - a CIRCULAR QUEUE for the waiting list (front / rear / count, FIFO)
   This module has no HTTP or file concerns, so it can be unit-tested alone.
   =========================================================================== */
'use strict';

const crypto = require('node:crypto');

const BUS_DEFINITIONS = [
    { id: 'BUS101', name: 'City Express', route: 'Chennai → Bengaluru', capacity: 20, waitCapacity: 8 },
    { id: 'BUS102', name: 'Super Fast', route: 'Bengaluru → Hyderabad', capacity: 24, waitCapacity: 10 },
    { id: 'BUS103', name: 'Night Rider', route: 'Hyderabad → Chennai', capacity: 16, waitCapacity: 6 }
];

function makePnr() {
    return 'PNR-' + crypto.randomBytes(3).toString('hex').toUpperCase();
}

function createBus(definition) {
    return {
        ...definition,
        seats: Array.from({ length: definition.capacity }, (_, i) => ({
            seatNo: i + 1,
            booked: false,
            name: '',
            phone: '',
            pnr: '',
            bookedAt: null
        })),
        queueItems: new Array(definition.waitCapacity).fill(null),
        front: 0,
        rear: -1,
        count: 0
    };
}

function createInitialState() {
    return {
        version: 2,
        buses: BUS_DEFINITIONS.map(createBus),
        history: [],
        updatedAt: new Date().toISOString()
    };
}

function resetBus(bus) {
    bus.seats = Array.from({ length: bus.capacity }, (_, i) => ({
        seatNo: i + 1, booked: false, name: '', phone: '', pnr: '', bookedAt: null
    }));
    bus.queueItems = new Array(bus.waitCapacity).fill(null);
    bus.front = 0;
    bus.rear = -1;
    bus.count = 0;
}

/* ------------------------- Circular queue -------------------------------- */
function enqueue(bus, passenger) {
    if (bus.count >= bus.waitCapacity) return false;
    bus.rear = (bus.rear + 1) % bus.waitCapacity;   // wrap around
    bus.queueItems[bus.rear] = passenger;
    bus.count++;
    return true;
}

function dequeue(bus) {
    const passenger = bus.queueItems[bus.front];
    bus.queueItems[bus.front] = null;
    bus.front = (bus.front + 1) % bus.waitCapacity; // wrap around
    bus.count--;
    return passenger;
}

function waitingList(bus) {
    const list = [];
    for (let i = 0; i < bus.count; i++) {
        const p = bus.queueItems[(bus.front + i) % bus.waitCapacity];
        if (p) list.push({ ...p, position: i + 1 });
    }
    return list;
}

/* --------------------------- Seat array ---------------------------------- */
function findFreeSeat(bus) {
    for (let i = 0; i < bus.capacity; i++) {
        if (!bus.seats[i].booked) return bus.seats[i].seatNo;
    }
    return -1;
}

function allotSeat(bus, seatNo, passenger) {
    const seat = bus.seats[seatNo - 1];
    seat.booked = true;
    seat.name = passenger.name;
    seat.phone = passenger.phone;
    seat.pnr = passenger.pnr;
    seat.bookedAt = new Date().toISOString();
}

/* --------------------------- Operations ---------------------------------- */
function book(bus, input) {
    const name = String(input.name || '').trim().slice(0, 50);
    const phone = String(input.phone || '').trim().slice(0, 15);
    if (!name || !phone) {
        return { ok: false, type: 'error', message: '[ERROR] Name and phone are required.' };
    }

    const passenger = {
        name, phone,
        pnr: String(input.pnr || makePnr()),
        requestedAt: new Date().toISOString()
    };
    const seatNo = findFreeSeat(bus);

    if (seatNo !== -1) {
        allotSeat(bus, seatNo, passenger);
        return {
            ok: true, type: 'success', seatNo, pnr: passenger.pnr,
            message: `[BOOKED] ${name} got seat ${seatNo} — PNR ${passenger.pnr}.`
        };
    }
    if (enqueue(bus, passenger)) {
        return {
            ok: true, type: 'waiting', pnr: passenger.pnr,
            message: `[WAITING] Bus full. ${name} joined the queue at position ${bus.count} — PNR ${passenger.pnr}.`
        };
    }
    return { ok: false, type: 'error', message: '[FULL] Bus and its waiting list are both full.' };
}

function cancel(bus, rawSeatNo) {
    const seatNo = Number(rawSeatNo);
    if (!Number.isInteger(seatNo) || seatNo < 1 || seatNo > bus.capacity) {
        return { ok: false, type: 'error', message: `[ERROR] Enter a seat number between 1 and ${bus.capacity}.` };
    }
    if (!bus.seats[seatNo - 1].booked) {
        return { ok: false, type: 'error', message: `[ERROR] Seat ${seatNo} is already available.` };
    }

    const oldName = bus.seats[seatNo - 1].name;
    bus.seats[seatNo - 1] = {
        seatNo, booked: false, name: '', phone: '', pnr: '', bookedAt: null
    };

    if (bus.count > 0) {
        const next = dequeue(bus);                    // FIFO: front of the queue
        allotSeat(bus, seatNo, next);                 // keeps the passenger's PNR
        return {
            ok: true, type: 'success', seatNo, reallottedTo: next.name, pnr: next.pnr,
            message: `[ALLOTTED] Seat ${seatNo} freed from ${oldName} went to ${next.name} (PNR ${next.pnr}) — first in the queue.`
        };
    }
    return {
        ok: true, type: 'info', seatNo,
        message: `[CANCELLED] ${oldName}'s ticket removed. Seat ${seatNo} is now available.`
    };
}

function search(bus, rawName) {
    const name = String(rawName || '').trim().toLowerCase();
    const results = [];
    bus.seats.forEach((s) => {
        if (s.booked && s.name.trim().toLowerCase() === name) {
            results.push({ where: 'booked', seatNo: s.seatNo, name: s.name, phone: s.phone, pnr: s.pnr });
        }
    });
    waitingList(bus).forEach((p) => {
        if (p.name.trim().toLowerCase() === name) {
            results.push({ where: 'waiting', position: p.position, name: p.name, phone: p.phone, pnr: p.pnr });
        }
    });
    return results;
}

function snapshotBus(bus) {
    const bookedCount = bus.seats.filter((s) => s.booked).length;
    return {
        id: bus.id,
        name: bus.name,
        route: bus.route,
        capacity: bus.capacity,
        waitCapacity: bus.waitCapacity,
        booked: bookedCount,
        available: bus.capacity - bookedCount,
        seats: bus.seats.map((s) => ({ ...s })),
        waiting: waitingList(bus),
        front: bus.front,
        rear: bus.rear,
        count: bus.count
    };
}

module.exports = {
    BUS_DEFINITIONS, makePnr, createBus, createInitialState, resetBus,
    enqueue, dequeue, waitingList, findFreeSeat, allotSeat,
    book, cancel, search, snapshotBus
};
