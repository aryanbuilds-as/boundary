# Data Model Overview

All major entities use MongoDB ObjectId references. Deliveries live in a dedicated `deliveries` collection (never an unbounded embedded array).

## Identity & Scoped Permissions
- **`users`**: `name`, `username` (unique), `email` (unique), `passwordHash` (`select: false`), `accountType` (`USER` | `PLATFORM_ADMIN`), `tokenVersion`.
- **`refreshTokens`**: Hashed refresh tokens with TTL expiry and revocation timestamp.
- **`tournamentMembers`**: `(tournamentId, userId)` unique; `role: 'TOURNAMENT_ADMIN'`.
- **`scoringAssignments`**: Partial unique index enforces one `ACTIVE` scorer per match in first release.
- **`matchAdminAssignments`**: Tightly scoped match-level admin permissions (`MANAGE_MATCH_PLAYERS`, `MANAGE_PLAYING_XI`, optional `SCORE_MATCH`).

## Separate Player Profiles (Future Claim-Ready)
- **`playerProfiles`**: `fullName` (required), `phone` (required), `normalizedPhone` (indexed, **NOT** unique to permit shared family numbers/typos), `email` (optional), `userId` (nullable; partial unique index enforces 1:1 linking when populated), `profileStatus` (`UNCLAIMED` | `CLAIMED`), `phoneVerified`.
- **`playerProfileLinkAuditLogs`**: Append-only audit log for profile creation, claim, admin link, unlink, and phone updates.
- Public serializers (`serializePublicPlayer`) always strip `phone`, `normalizedPhone`, and `email`.

## Cricket Operations & MVP Audit
- **`teams`**, **`teamPlayers`**, **`tournaments`**, **`tournamentTeams`**, **`matches`**, **`innings`**, **`deliveries`** (unique `(inningsId, sequenceNumber)` and `(matchId, clientEventId)`), **`commentary`**, **`notifications`**, **`activityLogs`**.
- **`mvpCalculations`**: Versioned calculation snapshots (`formulaVersion: '1.0'`), benchmarks, component breakdowns, pressure indexes, top 3, and `isOriginalFinal`.
- **`manOfTheMatchAwards`**: Unique per `matchId`. Preserves immutable `systemGeneratedWinnerId`, score, and breakdown separately from `currentOfficialWinnerId` and `source` (`SYSTEM` | `ADMIN_OVERRIDE`).
- **`manOfTheMatchAuditLogs`**: Append-only log of `SYSTEM_DECLARED`, `ADMIN_OVERRIDE`, and `RECALCULATED_PRESERVED` events.
