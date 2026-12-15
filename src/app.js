/* ===========================================================================
   HTTP LAYER — REST API + static files + Server-Sent Events
   =========================================================================== */
'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const store = require('./store');
const dsa = require('./dsa');

const PUBLIC_DIR = path.join(__dirname, '..', 'public');

const MIME = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon'
};

function sendJson(res, status, payload) {
    const body = JSON.stringify(payload);
    res.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Length': Buffer.byteLength(body),
        'Cache-Control': 'no-store',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type'
    });
    res.end(body);
}

function readBody(req) {
    return new Promise((resolve, reject) => {
        let raw = '';
        req.on('data', (chunk) => {
            raw += chunk;
            if (raw.length > 10000) {
                reject(new Error('Request body too large'));
                req.destroy();
            }
        });
        req.on('end', () => {
            try { resolve(raw ? JSON.parse(raw) : {}); }
            catch (_) { reject(new Error('Invalid JSON body')); }
        });
        req.on('error', reject);
    });
}

function serveStatic(res, pathname) {
    const relative = pathname === '/' ? 'index.html' : decodeURIComponent(pathname).replace(/^\/+/, '');
    const filePath = path.resolve(PUBLIC_DIR, relative);
    const indexFile = path.join(PUBLIC_DIR, 'index.html');

    if (filePath !== indexFile && !filePath.startsWith(PUBLIC_DIR + path.sep)) {
        sendJson(res, 403, { error: 'Forbidden' });
        return;
    }
    fs.readFile(filePath, (err, data) => {
        if (err) {
            sendJson(res, 404, { error: 'File not found: ' + relative });
            return;
        }
        res.writeHead(200, {
            'Content-Type': MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
            'Cache-Control': 'no-store'
        });
        res.end(data);
    });
}

function handleSse(req, res) {
    res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        'Connection': 'keep-alive',
        'Access-Control-Allow-Origin': '*'
    });
    res.write('retry: 2000\n\n');

    const sendUpdate = () => {
        const payload = JSON.stringify({ updatedAt: store.getState().updatedAt });
        res.write(`event: update\ndata: ${payload}\n\n`);
    };
    sendUpdate();
    const unsubscribe = store.subscribe(sendUpdate);
    const heartbeat = setInterval(() => res.write(': ping\n\n'), 20000);

    req.on('close', () => {
        clearInterval(heartbeat);
        unsubscribe();
    });
}

function pickBus(input) {
    return store.getBus(input.busId) || store.getState().buses[0];
}

function addHistoryFor(entry) {
    store.addHistory(entry);
}

function createServer() {
    return http.createServer(async (req, res) => {
        if (req.method === 'OPTIONS') {
            sendJson(res, 204, {});
            return;
        }

        const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
        const route = url.pathname;

        try {
            /* ----------------------------- GET ------------------------------ */
            if (req.method === 'GET' && route === '/api/events') {
                handleSse(req, res);
                return;
            }

            if (req.method === 'GET' && route === '/api/state') {
                const s = store.getState();
                sendJson(res, 200, {
                    version: s.version,
                    buses: s.buses.map(dsa.snapshotBus),
                    history: s.history.slice(0, 20),
                    updatedAt: s.updatedAt
                });
                return;
            }

            if (req.method === 'GET' && route === '/api/search') {
                const bus = pickBus({ busId: url.searchParams.get('busId') });
                if (!bus) { sendJson(res, 404, { error: 'Bus not found' }); return; }
                const results = dsa.search(bus, url.searchParams.get('name'));
                sendJson(res, 200, {
                    ok: results.length > 0,
                    busId: bus.id,
                    results,
                    message: results.length
                        ? `${results.length} match(es) found on ${bus.name}.`
                        : `[NOT FOUND] No passenger by that name on ${bus.name}.`
                });
                return;
            }

            /* ---------------------------- POST ------------------------------ */
            if (req.method === 'POST') {
                const body = await readBody(req);

                if (route === '/api/book') {
                    const bus = pickBus(body);
                    if (!bus) { sendJson(res, 404, { error: 'Bus not found' }); return; }
                    const result = store.transact(() => {
                        const r = dsa.book(bus, body);
                        if (r.ok) {
                            addHistoryFor({
                                type: r.type, busId: bus.id, busName: bus.name,
                                seatNo: r.seatNo || null, pnr: r.pnr || null, message: r.message
                            });
                        }
                        return r;
                    });
                    sendJson(res, 200, result);
                    return;
                }

                if (route === '/api/cancel') {
                    const bus = pickBus(body);
                    if (!bus) { sendJson(res, 404, { error: 'Bus not found' }); return; }
                    const result = store.transact(() => {
                        const r = dsa.cancel(bus, body.seatNo);
                        if (r.ok) {
                            addHistoryFor({
                                type: r.type, busId: bus.id, busName: bus.name,
                                seatNo: r.seatNo || null, pnr: r.pnr || null, message: r.message
                            });
                        }
                        return r;
                    });
                    sendJson(res, 200, result);
                    return;
                }

                if (route === '/api/demo') {
                    const bus = pickBus(body);
                    if (!bus) { sendJson(res, 404, { error: 'Bus not found' }); return; }
                    const result = store.transact(() => {
                        dsa.resetBus(bus);
                        for (let i = 1; i <= bus.capacity; i++) {
                            dsa.book(bus, { name: `Passenger ${i}`, phone: `900000000${i}` });
                        }
                        [['WaitFirst', '111'], ['WaitSecond', '222'], ['WaitThird', '333']]
                            .forEach(([name, phone]) => dsa.book(bus, { name, phone }));
                        const message = `Demo loaded on ${bus.name}: all ${bus.capacity} seats full + ${bus.count} waiting.`;
                        addHistoryFor({ type: 'info', busId: bus.id, busName: bus.name, message });
                        return { ok: true, type: 'info', message };
                    });
                    sendJson(res, 200, result);
                    return;
                }

                if (route === '/api/reset') {
                    const bus = pickBus(body);
                    if (!bus) { sendJson(res, 404, { error: 'Bus not found' }); return; }
                    const result = store.transact(() => {
                        dsa.resetBus(bus);
                        const message = `${bus.name} was reset — all seats and its waiting list cleared.`;
                        addHistoryFor({ type: 'info', busId: bus.id, busName: bus.name, message });
                        return { ok: true, type: 'info', message };
                    });
                    sendJson(res, 200, result);
                    return;
                }

                if (route === '/api/reset-all') {
                    const result = store.transact((s) => {
                        s.buses.forEach(dsa.resetBus);
                        s.history = [];                       // clean slate
                        addHistoryFor({ type: 'info', busName: 'All buses', message: 'Entire fleet was reset.' });
                        return { ok: true, type: 'info', message: 'Entire fleet was reset.' };
                    });
                    sendJson(res, 200, result);
                    return;
                }
            }

            if (req.method === 'GET') {
                if (route.startsWith('/api/')) {
                    sendJson(res, 404, { error: 'Endpoint not found: ' + route });
                    return;
                }
                serveStatic(res, route);
                return;
            }

            sendJson(res, 404, { error: 'Endpoint not found: ' + route });
        } catch (err) {
            sendJson(res, 500, { error: err.message || 'Internal server error' });
        }
    });
}

module.exports = { createServer };
