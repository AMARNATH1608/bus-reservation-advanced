/* ===========================================================================
   STORE — persistence, history and change notifications
   ---------------------------------------------------------------------------
   - Atomic JSON writes (write temp file, then rename) avoid corrupt files
   - Keeps a rolling transaction history for the UI
   - Subscribers are notified after every mutation (used by Server-Sent Events)
   =========================================================================== */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { createInitialState } = require('./dsa');

const DATA_DIR = path.join(__dirname, '..', 'data');
const DATA_FILE = path.join(DATA_DIR, 'state.json');
const HISTORY_LIMIT = 60;

let state = loadState();
const subscribers = new Set();

function loadState() {
    try {
        const saved = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
        if (saved.version === 2 && Array.isArray(saved.buses) &&
            saved.buses.length > 0 && Array.isArray(saved.history)) {
            return saved;
        }
    } catch (_) {
        /* Missing or invalid file -> start from a clean fleet. */
    }
    return createInitialState();
}

function persist() {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const temp = DATA_FILE + '.tmp';
    fs.writeFileSync(temp, JSON.stringify(state, null, 2));
    fs.renameSync(temp, DATA_FILE);          // atomic on the same volume
}

function notify() {
    for (const listener of subscribers) {
        try { listener(); } catch (_) { /* a dead client must not break the server */ }
    }
}

function getState() { return state; }

function getBus(busId) {
    return state.buses.find((b) => b.id === busId) || null;
}

/* Mutate state, save it, then tell all connected browsers. */
function transact(mutator) {
    const result = mutator(state);
    state.updatedAt = new Date().toISOString();
    persist();
    notify();
    return result;
}

function addHistory(entry) {
    state.history.unshift({
        id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
        time: new Date().toISOString(),
        ...entry
    });
    if (state.history.length > HISTORY_LIMIT) state.history.pop();
}

function subscribe(listener) {
    subscribers.add(listener);
    return () => subscribers.delete(listener);
}

module.exports = {
    getState, getBus, transact, addHistory, subscribe,
    DATA_FILE, HISTORY_LIMIT
};
