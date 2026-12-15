/* ===========================================================================
   ADVANCED FRONTEND
   - REST calls for every action
   - Server-Sent Events for live multi-tab updates
   - Bus fleet selector, PNR e-tickets, persisted history
   =========================================================================== */
'use strict';

let state = null;
let currentBusId = null;
let eventSource = null;
const activityLog = [];

const el = (id) => document.getElementById(id);

function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (c) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[c]);
}

function addLog(message, type = 'info') {
    activityLog.unshift({ time: new Date().toLocaleTimeString(), message, type });
    if (activityLog.length > 12) activityLog.pop();
    renderActivity();
}

function renderActivity() {
    el('log').innerHTML = activityLog.map((entry) =>
        `<li class="${entry.type}"><span class="time">${entry.time}</span>` +
        `<span>${escapeHtml(entry.message)}</span></li>`).join('');
}

function setStatus(text, cssClass) {
    el('serverStatus').textContent = text;
    el('serverStatus').className = 'server-status ' + cssClass;
}

function setBusy(busy) {
    document.querySelectorAll('button').forEach((b) => { b.disabled = busy; });
}

/* ------------------------------- API -------------------------------------- */
async function api(path, options = {}) {
    const response = await fetch(path, {
        headers: { 'Content-Type': 'application/json' },
        ...options
    });
    let data = {};
    try { data = await response.json(); } catch (_) { /* no body */ }
    if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
    return data;
}

function buses() { return state ? state.buses : []; }
function currentBus() { return buses().find((b) => b.id === currentBusId) || buses()[0] || null; }

async function refresh(silent = false) {
    try {
        state = await api('/api/state');
        if (!currentBusId || !buses().some((b) => b.id === currentBusId)) {
            currentBusId = buses()[0]?.id || null;
        }
        render();
        if (!silent) setStatus('● Connected', 'online');
    } catch (err) {
        setStatus('● Server offline', 'offline');
        if (!silent) addLog('[ERROR] Cannot reach backend: ' + err.message, 'error');
    }
}

async function mutate(fn) {
    setBusy(true);
    try {
        const result = await fn();
        addLog(result.message, result.ok === false ? 'error' : (result.type || 'info'));
        await refresh(true);
    } catch (err) {
        addLog('[ERROR] ' + err.message, 'error');
    } finally {
        setBusy(false);
    }
}

/* ----------------------------- Rendering ---------------------------------- */
function render() {
    const bus = currentBus();
    if (!bus) return;

    renderBusTabs();
    el('statTotal').textContent = bus.capacity;
    el('statBooked').textContent = bus.booked;
    el('statAvailable').textContent = bus.available;
    el('statWaiting').textContent = bus.count;

    el('seatTitle').textContent = `${bus.name} — seat layout`;
    el('busRouteLabel').textContent = `${bus.route} · ${bus.capacity} seats · ${bus.waitCapacity} waiting places`;
    el('bookNote').textContent = `Booking on ${bus.name} (${bus.route}). ` +
        `If full, you join its waiting list.`;
    el('queueTitle').innerHTML = `Waiting List <small>— ${escapeHtml(bus.name)} (Circular Queue)</small>`;
    el('cancelSeat').max = bus.capacity;

    el('seatGrid').innerHTML = bus.seats.map((s) =>
        `<div class="seat ${s.booked ? 'booked' : 'available'}" data-seat="${s.seatNo}" ` +
        `title="Seat ${s.seatNo}${s.booked ? ' — ' + escapeHtml(s.name) + ' · ' + escapeHtml(s.pnr) : ' — available'}" ` +
        `aria-label="Seat ${s.seatNo}, ${s.booked ? 'booked by ' + escapeHtml(s.name) : 'available'}">` +
        `<div class="seat-head"></div>` +
        `<div class="seat-back"><span class="seat-num">${s.seatNo}</span>` +
        `<span class="seat-info">${s.booked ? escapeHtml(s.name) : 'FREE'}</span></div>` +
        `<div class="seat-arm left"></div><div class="seat-arm right"></div>` +
        `<div class="seat-base"></div></div>`).join('');

    const booked = bus.seats.filter((s) => s.booked);
    el('bookingDetails').innerHTML = booked.length
        ? booked.map((s) =>
            `<div class="detail-row"><b>Seat ${s.seatNo}</b> — ${escapeHtml(s.name)}` +
            ` <small>(${escapeHtml(s.pnr)})</small></div>`).join('')
        : '<p class="empty">No seats are booked yet.</p>';

    el('qFront').textContent = bus.front;
    el('qRear').textContent = bus.rear;
    el('qCount').textContent = bus.count;
    el('qCap').textContent = bus.waitCapacity;

    if (bus.waiting.length === 0) {
        el('queueView').innerHTML = '<p class="empty">Waiting list is empty — ' +
            'fill all seats to see FIFO re-allotment.</p>';
    } else {
        let html = '';
        bus.waiting.forEach((p, i) => {
            if (i > 0) html += '<span class="q-arrow">→</span>';
            html += `<div class="q-node"><span class="pos">Position ${p.position}` +
                `${i === 0 ? ' · FRONT' : ''}</span>` +
                `<span class="name">${escapeHtml(p.name)}</span>` +
                `<span class="phone">${escapeHtml(p.phone)}</span>` +
                `<span class="pnr">${escapeHtml(p.pnr)}</span></div>`;
        });
        el('queueView').innerHTML = html;
    }
    renderHistory();
}

function renderBusTabs() {
    el('busTabs').innerHTML = buses().map((b) => {
        const fill = Math.round((b.booked / b.capacity) * 100);
        return `<button class="bus-tab ${b.id === currentBusId ? 'active' : ''}" data-bus="${b.id}">` +
            `<span class="service-top"><span class="service-icon">🚌</span>` +
            `<span class="service-name">${escapeHtml(b.name)}</span>` +
            `<span class="service-badge">${b.capacity} seats</span></span>` +
            `<span class="service-route">${escapeHtml(b.route).replace('→', '<b>→</b>')}</span>` +
            `<span class="service-bar"><i style="width:${fill}%"></i></span>` +
            `<span class="service-meta"><span>${b.booked}/${b.capacity} booked</span>` +
            `<span class="wait">${b.count} waiting</span></span></button>`;
    }).join('');
}

function renderHistory() {
    if (!state || !state.history.length) {
        el('historyList').innerHTML = '<li class="empty">No transactions yet.</li>';
        return;
    }
    el('historyList').innerHTML = state.history.slice(0, 12).map((h) =>
        `<li class="${h.type}"><span class="time">${
            new Date(h.time).toLocaleTimeString()}</span>` +
        `<span class="bus-tag">${escapeHtml(h.busName || h.busId || 'System')}</span>` +
        `<span>${escapeHtml(h.message)}</span></li>`).join('');
}

/* ------------------------------ E-ticket ---------------------------------- */
function openTicket(seat) {
    const bus = currentBus();
    el('ticketBus').textContent = bus.name;
    el('ticketRoute').textContent = bus.route;
    el('ticketName').textContent = seat.name;
    el('ticketSeat').textContent = seat.seatNo;
    el('ticketPnr').textContent = seat.pnr;
    el('ticketPhone').textContent = seat.phone;
    el('ticketTime').textContent = seat.bookedAt
        ? new Date(seat.bookedAt).toLocaleString() : '—';
    el('ticketModal').classList.remove('hidden');
}
function closeTicket() { el('ticketModal').classList.add('hidden'); }

/* -------------------------- Live updates (SSE) ----------------------------- */
function connectEvents() {
    if (eventSource) eventSource.close();
    eventSource = new EventSource('/api/events');
    eventSource.onopen = () => setStatus('● Live updates on', 'online');
    eventSource.onerror = () => setStatus('● Reconnecting…', 'connecting');
    eventSource.addEventListener('update', () => refresh(true));
}

/* -------------------------------- Events ---------------------------------- */
el('busTabs').addEventListener('click', (e) => {
    const tab = e.target.closest('.bus-tab');
    if (!tab) return;
    currentBusId = tab.dataset.bus;
    render();
});

el('bookForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = el('bookName').value.trim();
    const phone = el('bookPhone').value.trim();
    if (!name || !phone) { addLog('[ERROR] Name and phone are required.', 'error'); return; }
    mutate(() => api('/api/book', {
        method: 'POST', body: JSON.stringify({ busId: currentBusId, name, phone })
    }));
    el('bookName').value = '';
    el('bookPhone').value = '';
});

el('cancelForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const seatNo = Number(el('cancelSeat').value);
    mutate(() => api('/api/cancel', {
        method: 'POST', body: JSON.stringify({ busId: currentBusId, seatNo })
    }));
    el('cancelSeat').value = '';
});

el('searchForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = el('searchName').value.trim();
    setBusy(true);
    try {
        const query = `/api/search?busId=${encodeURIComponent(currentBusId)}&name=${encodeURIComponent(name)}`;
        const result = await api(query);
        addLog(result.message, result.ok ? 'success' : 'error');
        result.results.forEach((r) => addLog(r.where === 'booked'
            ? `${r.name} — seat ${r.seatNo}, PNR ${r.pnr} (${r.phone}).`
            : `${r.name} — waiting at position ${r.position}, PNR ${r.pnr}.`, 'info'));
    } catch (err) {
        addLog('[ERROR] ' + err.message, 'error');
    } finally {
        setBusy(false);
    }
});

el('seatGrid').addEventListener('click', (e) => {
    const seatEl = e.target.closest('.seat');
    if (!seatEl || !state) return;
    const bus = currentBus();
    const seatNo = Number(seatEl.dataset.seat);
    const seat = bus.seats[seatNo - 1];
    if (seat.booked) {
        openTicket(seat);
    } else {
        el('cancelSeat').value = seatNo;
        addLog(`[INFO] Seat ${seatNo} on ${bus.name} is available.`, 'info');
    }
});

el('demoBtn').addEventListener('click', () =>
    mutate(() => api('/api/demo', {
        method: 'POST', body: JSON.stringify({ busId: currentBusId })
    }))
);

el('resetBtn').addEventListener('click', () =>
    mutate(() => api('/api/reset', {
        method: 'POST', body: JSON.stringify({ busId: currentBusId })
    }))
);

el('resetAllBtn').addEventListener('click', () =>
    mutate(() => api('/api/reset-all', { method: 'POST', body: '{}' }))
);

el('closeModal').addEventListener('click', closeTicket);
el('printTicket').addEventListener('click', () => window.print());
el('ticketModal').addEventListener('click', (e) => {
    if (e.target === el('ticketModal')) closeTicket();
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeTicket(); });

/* -------------------------------- Startup --------------------------------- */
(async function start() {
    await refresh();
    connectEvents();
    addLog('Connected to advanced backend. Live updates enabled.', 'info');
})();
