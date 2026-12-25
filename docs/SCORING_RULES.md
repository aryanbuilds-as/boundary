# Cricket Scoring Rules & Assumptions

Implemented deterministically in `backend/src/services/scoring/scoringEngine.js`.

- **Formats**: `T10`, `T20`, `ODI`, and `CUSTOM` (configurable overs per innings, max overs per bowler, players per team).
- **Extras**: Wides and no-balls add configurable penalty runs (default 1) and are **illegal deliveries** (do not advance legal ball count). Byes and leg-byes are legal deliveries and are excluded from bowler runs conceded.
- **Strike rotation**: Physical runs (`batterRuns + overthrowRuns + bye + legBye + extra wides`) rotate strike on odd counts. End of over (6 legal balls) swaps strike.
- **Wickets**:
  - Bowler-credited: `BOWLED`, `CAUGHT`, `LBW`, `STUMPED` (also on wide), `HIT_WICKET`.
  - Uncredited: `RUN_OUT`, `OBSTRUCTING_FIELD`, `HIT_BALL_TWICE`, `TIMED_OUT`, `RETIRED_OUT`.
- **Maiden over**: 6 legal balls in an over with 0 bowler-conceded runs.
- **Innings completion**: Target reached (`totalRuns >= targetRuns`), All out (`wickets >= maxWickets`), or Overs completed (`legalBalls >= oversLimit * 6`).
- **NRR**: When an innings ends `ALL_OUT`, the full quota of overs is used in the denominator.
- **Undo / Correction**: Soft-marks undone deliveries (`isUndone: true`), replays all remaining deliveries deterministically, recalculates innings/match snapshots and MVP scores, and writes an `ActivityLog` entry.
- **Idempotency**: Every delivery requires a unique `clientEventId` per match; duplicates safely return the existing record.
