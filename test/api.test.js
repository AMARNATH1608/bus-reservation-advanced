'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('../src/app');

let server;
let base;

function post(path, body) {
    return fetch(base + path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
    }).then((r) => r.json());
}

test.before(async () => {
    server = createServer();
    await new Promise((resolve) => server.listen(0, resolve));
    base = `http://127.0.0.1:${server.address().port}`;
    await post('/api/reset-all', {});
});

test.after(async () => {
    await new Promise((resolve) => server.close(resolve));
});

test('GET /api/state returns the whole fleet with queue internals', async () => {
    const res = await fetch(base + '/api/state');
    const data = await res.json();

    assert.equal(res.status, 200);
    assert.equal(data.buses.length, 3);
    assert.deepEqual(data.buses.map((b) => b.capacity), [20, 24, 16]);
    assert.equal(typeof data.buses[0].front, 'number');
    assert.equal(Array.isArray(data.history), true);
});

test('book → search → cancel works through the REST API', async () => {
    const booked = await post('/api/book', { busId: 'BUS101', name: 'ApiGuy', phone: '999' });
    assert.equal(booked.ok, true);
    assert.equal(booked.seatNo, 1);
    assert.match(booked.pnr, /^PNR-/);

    const search = await (await fetch(base + '/api/search?busId=BUS101&name=apiguy')).json();
    assert.equal(search.ok, true);
    assert.equal(search.results[0].seatNo, 1);

    const cancelled = await post('/api/cancel', { busId: 'BUS101', seatNo: 1 });
    assert.equal(cancelled.ok, true);
    assert.equal(cancelled.message.includes('now available'), true);
});

test('the demo endpoint fills a bus and the queue, then cancel demonstrates FIFO', async () => {
    const demo = await post('/api/demo', { busId: 'BUS102' });
    assert.equal(demo.ok, true);

    let state = await (await fetch(base + '/api/state')).json();
    const bus = state.buses.find((b) => b.id === 'BUS102');
    assert.equal(bus.booked, 24);
    assert.equal(bus.count, 3);

    const cancel = await post('/api/cancel', { busId: 'BUS102', seatNo: 1 });
    assert.equal(cancel.reallottedTo, 'WaitFirst');

    state = await (await fetch(base + '/api/state')).json();
    const after = state.buses.find((b) => b.id === 'BUS102');
    assert.equal(after.seats[0].name, 'WaitFirst');
    assert.equal(after.count, 2);
    assert.equal(after.front, 1);
});

test('history is persisted by the server', async () => {
    const state = await (await fetch(base + '/api/state')).json();
    assert.equal(state.history.length > 0, true);
    assert.equal(typeof state.history[0].time, 'string');
    assert.equal(typeof state.history[0].message, 'string');
});

test('SSE endpoint negotiates an event stream', async () => {
    const controller = new AbortController();
    try {
        const response = await fetch(base + '/api/events', { signal: controller.signal });
        assert.match(response.headers.get('content-type'), /text\/event-stream/);
        const reader = response.body.getReader();
        const { value } = await reader.read();
        assert.match(Buffer.from(value).toString(), /event: update/);
    } finally {
        controller.abort();
    }
});

test('unknown endpoints return JSON 404', async () => {
    const response = await fetch(base + '/api/nope');
    assert.equal(response.status, 404);
    assert.equal((await response.json()).error.includes('Endpoint not found'), true);
});
