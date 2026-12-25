# Testing Guide

## Backend Tests (Jest + Supertest + mongodb-memory-server)
```bash
npm run test:backend
```
- `tests/unit/scoringEngine.test.js`: Dot/1/2/3/4/6, strike rotation, end-of-over swap, wides, no-balls, byes, leg-byes, bowler-credited vs run-out wickets, maidens, all-out, overs completion, chase, tie, undo.
- `tests/unit/mvpService.test.js`: Pressure index bounds & fallback, SR floor/cap, economy floor/cap, direct-hit vs assisted run-out, winning-team preference in top 3, provisional live state, abandoned unavailable state.
- `tests/unit/pointsTable.test.js`: Full-quota NRR rule when a team is all out.
- `tests/integration/api.test.js`: Forgot/reset-password 404 check, registration privilege-escalation rejection, tournament creation & scoping, player creation with required phone + normalization + public privacy check, scorer assignment & revocation, idempotent scoring, automatic Man of the Match declaration on completion, override validation, private audit history preservation, and public API secrecy.

## Frontend Tests (Vitest + React Testing Library)
```bash
npm run test:frontend
```
- `src/test/app.test.jsx`: Login page omits forgot/reset-password links, Register page omits role selector & explains account vs player separation, `LiveMvpLeaderboard` shows Provisional with no Accept Prediction button, `ManOfTheMatchPanel` shows System-Generated Award with no approval copy.

## Production Build
```bash
npm run build
```
