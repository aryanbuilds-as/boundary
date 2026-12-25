# API Reference (`/api/v1`)

All responses use `{ success: boolean, data?: ..., error?: { code, message, details? } }`.

## Health
- `GET /api/v1/health` — Public health check.

## Authentication (No forgot-password / reset-password endpoints)
- `POST /api/v1/auth/register` — Public. Creates `USER` only. Rejects `role`, `accountType`, `isAdmin`, `permissions`, `roles`.
- `POST /api/v1/auth/login` — Public. Common login for all account types (`identifier`, `password`).
- `POST /api/v1/auth/refresh` — Rotate refresh token and issue new access token.
- `POST /api/v1/auth/logout` — Revoke refresh token and clear cookies.
- `POST /api/v1/auth/change-password` — Authenticated only.

## Users, Notifications & Platform Admin
- `GET /api/v1/users/me` — Current user + scoped permissions summary.
- `PATCH /api/v1/users/me` — Update display name / avatar.
- `GET /api/v1/users/search?q=` — Authenticated privacy-scoped user search (`name`, `username`, `avatarUrl` only).
- `GET /api/v1/notifications`, `PATCH /api/v1/notifications/:id/read`, `PATCH /api/v1/notifications/read-all`
- `GET /api/v1/platform/overview`, `GET /api/v1/platform/users`, `POST /api/v1/platform/appoint-admin` — `PLATFORM_ADMIN` only.

## Tournaments, Teams & Players
- `GET /api/v1/tournaments` — Public list (or `?mine=true` when authenticated).
- `POST /api/v1/tournaments` — Any authenticated `USER`; creator becomes `TOURNAMENT_ADMIN` of that tournament only.
- `GET /api/v1/tournaments/:idOrSlug` — Public for `PUBLIC`/`UNLISTED`; admin-only for `PRIVATE`.
- `PATCH /api/v1/tournaments/:tournamentId`, `DELETE /api/v1/tournaments/:tournamentId` — Tournament admin / Platform admin.
- `GET /api/v1/tournaments/:tournamentId/teams`, `POST /api/v1/tournaments/:tournamentId/teams`
- `GET /api/v1/tournaments/:tournamentId/players` — Public omits `phone`, `normalizedPhone`, `email`.
- `POST /api/v1/tournaments/:tournamentId/players` — Requires `fullName` + `phone` (normalized E.164). Creates `UNCLAIMED` profile with `userId: null`.
- `PATCH /api/v1/tournaments/:tournamentId/players/:playerId`
- `GET /api/v1/tournaments/:tournamentId/points-table`
- `GET /api/v1/tournaments/:tournamentId/leaderboards`

## Matches, Assignments & Scoring
- `GET /api/v1/matches`, `POST /api/v1/tournaments/:tournamentId/matches`, `PATCH /api/v1/matches/:matchId`
- `POST /api/v1/matches/:matchId/players` — Match-scoped admin player creation.
- `GET/POST/DELETE /api/v1/matches/:matchId/scorer-assignments` — Tournament admin / Platform admin.
- `GET/POST/DELETE /api/v1/matches/:matchId/admin-assignments` — Tournament admin / Platform admin.
- `GET /api/v1/scorer/matches` — Active assigned matches for authenticated scorer.
- `POST /api/v1/matches/:matchId/innings` — Authorized scorer/admin.
- `POST /api/v1/matches/:matchId/deliveries` — Idempotent (`clientEventId`).
- `POST /api/v1/matches/:matchId/deliveries/:deliveryId/undo` — Authorized scorer/admin.
- `PATCH /api/v1/matches/:matchId/deliveries/:deliveryId` — Correction with required `reason`.
- `GET /api/v1/matches/:matchId/live`, `/scorecard`, `/commentary`, `POST /commentary`

## Statistical MVP & Man of the Match
- `GET /api/v1/matches/:matchId/mvp-leaderboard` — Public. Provisional while live, final after completion.
- `GET /api/v1/matches/:matchId/man-of-the-match` — Public-safe official award only (never exposes private override reason/admin identity).
- `PUT /api/v1/matches/:matchId/man-of-the-match` — Tournament admin / Platform admin. Requires `playerId`, `reason` (≥5 chars), `confirmed: true`.
- `GET /api/v1/matches/:matchId/man-of-the-match/history` — Admin-only append-only change history.
