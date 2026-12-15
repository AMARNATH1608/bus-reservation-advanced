'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const dsa = require('../src/dsa');

function freshBus(overrides = {}) {
    return dsa.createBus({
        id: 'TEST', name: 'Test Bus', route: 'A → B', capacity: 4, waitCapacity: 3,
        ...overrides
    });
}

test('a new bus has an empty seat array and empty queue', () => {
    const bus = freshBus();
    assert.equal(bus.seats.length, 4);
    assert.equal(bus.seats.every((s) => !s.booked), true);
    assert.equal(bus.count, 0);
    assert.equal(bus.front, 0);
    assert.equal(bus.rear, -1);
});

test('booking allots the first free seat with a PNR', () => {
    const bus = freshBus();
    const first = dsa.book(bus, { name: 'Alice', phone: '111' });
    const second = dsa.book(bus, { name: 'Bob', phone: '222' });

    assert.equal(first.ok, true);
    assert.equal(first.seatNo, 1);
    assert.match(first.pnr, /^PNR-[0-9A-F]{6}$/);
    assert.equal(second.seatNo, 2);
    assert.equal(bus.seats[0].name, 'Alice');
});

test('cancellation re-allots the freed seat to the first waiting passenger (FIFO)', () => {
    const bus = freshBus();
    for (let i = 1; i <= 4; i++) dsa.book(bus, { name: `P${i}`, phone: '1' });
    const w1 = dsa.book(bus, { name: 'WaitFirst', phone: '2', pnr: 'PNR-WAIT1' });
    const w2 = dsa.book(bus, { name: 'WaitSecond', phone: '3' });

    assert.equal(w1.type, 'waiting');
    assert.equal(w2.message.includes('position 2'), true);

    const result = dsa.cancel(bus, 1);
    assert.equal(result.ok, true);
    assert.equal(result.reallottedTo, 'WaitFirst');
    assert.equal(bus.seats[0].name, 'WaitFirst');
    assert.equal(bus.seats[0].pnr, 'PNR-WAIT1');   // PNR survives the queue
    assert.equal(bus.count, 1);
    assert.equal(bus.front, 1);
    assert.equal(dsa.waitingList(bus)[0].name, 'WaitSecond');
});

test('the queue wraps around the array without losing FIFO order', () => {
    const bus = freshBus({ capacity: 1, waitCapacity: 3 });
    dsa.book(bus, { name: 'Occupant', phone: '1' });

    dsa.book(bus, { name: 'A', phone: '1' });
    dsa.book(bus, { name: 'B', phone: '2' });
    dsa.book(bus, { name: 'C', phone: '3' });
    assert.deepEqual(dsa.waitingList(bus).map((p) => p.name), ['A', 'B', 'C']);

    dsa.cancel(bus, 1);                       // dequeues A, front becomes 1
    dsa.book(bus, { name: 'D', phone: '4' }); // enqueues at wrapped rear (index 0)

    assert.deepEqual(dsa.waitingList(bus).map((p) => p.name), ['B', 'C', 'D']);
    assert.equal(bus.rear, 0);                // proof of circular wrap-around
    assert.equal(bus.front, 1);
});

test('search is case-insensitive across seats and the waiting list', () => {
    const bus = freshBus();
    dsa.book(bus, { name: 'Alice', phone: '111' });
    for (let i = 2; i <= 4; i++) dsa.book(bus, { name: `P${i}`, phone: '1' });
    dsa.book(bus, { name: 'WaitingGuy', phone: '9' });

    const results = dsa.search(bus, '  aLiCe  ');
    assert.equal(results.length, 1);
    assert.equal(results[0].where, 'booked');
    assert.equal(dsa.search(bus, 'waitingguy')[0].where, 'waiting');
});

test('invalid cancellation is rejected without changing state', () => {
    const bus = freshBus();
    const bad = dsa.cancel(bus, 99);
    assert.equal(bad.ok, false);
    assert.equal(bus.count, 0);
});
