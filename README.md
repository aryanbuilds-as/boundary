# Boundary — Cricket Tournament & Live Scoring Platform

A full-stack, monolithic MERN + Socket.IO + PWA cricket tournament management and live-scoring platform built using the **Boundary** design system created in Google Stitch.

## Key Features

- **One common authentication system** (`/login`, `/register`): Public registration creates `USER` accounts only (no role selector, rejects privilege-escalation fields). No forgot-password or reset-password flows.
- **Controlled `PLATFORM_ADMIN` bootstrap**: Secure env-driven CLI script (`bootstrap-admin`).
- **Scoped permissions**: `TOURNAMENT_ADMIN` (per tournament), `MATCH_ADMIN` (per match), `SCORER` (one active scorer per match), and separate `PlayerProfile` (`UNCLAIMED` / `CLAIMED`, nullable `userId`, required normalized E.164 phone number).
- **Deterministic cricket scoring engine**: T10, T20, ODI, and Custom formats; wides, no-balls, byes, leg-byes, overthrows, strike rotation, maidens, bowler-credited vs. uncredited wickets, undo, corrections, and idempotency via `(matchId, clientEventId)`.
- **Real-time updates & offline PWA**: Socket.IO rooms + reconnect recovery, `vite-plugin-pwa`, and IndexedDB offline delivery queue with FIFO idempotent sync.
- **Statistical MVP Formula v1.0 & Automatic Man of the Match**: Provisional top-three **Live MVP Leaderboard** during play; automatic **System-Generated Award** on match completion (never waits for admin approval); optional tournament-admin override with mandatory reason, confirmation, and append-only private audit history.

## Local Setup

### 1. Install dependencies
```bash
npm run install:all
```

### 2. Configure environment variables
Copy `backend/.env.example` to `backend/.env` and `frontend/.env.example` to `frontend/.env`.
Set `MONGODB_URI` to your MongoDB Atlas (or local MongoDB) connection string and configure strong random values for `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET`.

### 3. Seed demo data (development only)
```bash
npm run seed
```
Demo local-development accounts created by `seed.js` (never use in production):
- Tournament Admin: `admin.demo@boundary.local` / `DemoPass123!`
- Assigned Scorer (Match 1): `scorer.demo@boundary.local` / `DemoPass123!`
- Linked Player (Arjun Sharma): `player.demo@boundary.local` / `DemoPass123!`

### 4. Run locally
```bash
npm run dev:backend
npm run dev:frontend
```

### 5. Run tests & production build
```bash
npm test
npm run build
```

## Documentation
- [API Reference](docs/API.md)
- [Data Model](docs/DATA_MODEL.md)
- [Scoring Rules](docs/SCORING_RULES.md)
- [MVP Calculation v1.0](docs/MVP_CALCULATION.md)
- [Deployment Guide](docs/DEPLOYMENT.md)
- [Testing Guide](docs/TESTING.md)
- [Stitch Design System](docs/STITCH_DESIGN.md)
- [Implementation Status](docs/IMPLEMENTATION_STATUS.md)
