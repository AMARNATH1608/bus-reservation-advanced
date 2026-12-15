# Bus Reservation System v2 — Advanced Full-Stack DSA Project

An advanced version of the DSA mini project with a layered backend, a fleet of
buses, PNR e-tickets, persistent history and real-time browser updates.

## What's new (compared to v1)

| Feature | Details |
| --- | --- |
| **Multi-bus fleet** | 3 buses with different capacities (20 / 24 / 16 seats) and waiting-list sizes |
| **PNR tickets** | Every booking gets a unique `PNR-XXXXXX`; click a booked seat for a printable e-ticket |
| **Persistent history** | Last 60 transactions saved in `data/state.json` and shown in the UI |
| **Live updates** | Server-Sent Events (`/api/events`) — every browser tab updates instantly after any change |
| **Atomic persistence** | Temp-file + rename writes prevent a corrupt data file |
| **Layered architecture** | `src/dsa.js` (pure logic), `src/store.js` (persistence/history), `src/app.js` (HTTP) |
| **Automated tests** | `node:test` unit + API tests (`npm test`) |
| **Fleet reset** | Reset one bus or the entire fleet |

## Run

```powershell
cd "C:\Users\Arun\Documents\Default Project\bus-reservation-advanced"
npm start
```

Open **http://localhost:3001**. No `npm install` needed — zero dependencies.

- `npm run dev` → auto-restart on file changes
- `npm test` → run all automated tests

## Project structure

```
bus-reservation-advanced/
├── server.js                 entry point (port 3001)
├── src/
│   ├── dsa.js                array of seats + circular queue (pure, testable)
│   ├── store.js              JSON persistence, history, change subscribers
│   └── app.js                REST API, static files, SSE endpoint
├── public/
│   ├── index.html            UI: fleet tabs, forms, queue, history, ticket modal
│   ├── style.css             styling + print stylesheet
│   └── app.js                frontend: fetch calls + EventSource
├── test/
│   ├── dsa.test.js           unit tests for queue/array logic
│   └── api.test.js           end-to-end API tests
└── data/state.json           created automatically on first run
```

## API

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/api/state` | Whole fleet snapshot + history |
| GET | `/api/events` | SSE stream of update events |
| POST | `/api/book` | `{ busId, name, phone }` |
| POST | `/api/cancel` | `{ busId, seatNo }` |
| GET | `/api/search?busId=&name=` | Search seats and waiting list |
| POST | `/api/demo` | `{ busId }` — fill bus + 3 waiters |
| POST | `/api/reset` | `{ busId }` |
| POST | `/api/reset-all` | Clear the whole fleet |

## DSA concepts demonstrated

- **Array of structs** — each bus has a `seats[]` array; `findFreeSeat()` is a linear search.
- **Circular queue** — `queueItems[]` with `front`, `rear`, `count`; enqueue at
  `(rear + 1) % waitCapacity`, dequeue at `(front + 1) % waitCapacity`.
- **FIFO** — on cancellation, the front waiting passenger is dequeued and gets
  the freed seat, keeping their original PNR.
- **Modularity** — DSA logic is isolated from HTTP and storage so it can be unit tested.

## Viva demo

1. Run `npm test` — show all unit and API tests passing.
2. Open the app, select **City Express**, click **⚡ Load FIFO Demo**.
3. Cancel seat **1** → **WaitFirst** gets it (queue 3 → 2, `front` 0 → 1).
4. Click the booked seat **1** → printable e-ticket with PNR.
5. Open the page in a **second browser tab** and watch both update live (SSE).
6. Refresh the browser — history and bookings reload from `data/state.json`.
