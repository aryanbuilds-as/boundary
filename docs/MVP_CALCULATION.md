# Cricket MVP Calculation — Formula v1.0

Implemented in `backend/src/services/statistics/mvpService.js` and persisted via `mvpPersistenceService.js`. This is an original, transparent platform formula — **not** an official ICC formula and **not** a reproduction of CricHeroes' proprietary algorithm.

## Components

### 1. Batting Points
$$B = \frac{R}{10} + 0.25(4s) + 0.5(6s) + S$$
$$S = \max\left(0, \min\left(3, \frac{SR - P}{10}\right)\right)$$
- `S` is floored at `0` (no negative penalty for slow batting) and capped at `3`.

### 2. Bowling Points
$$W = 3.5\,WK + 0.05\,D + 2\,M + E$$
$$E = \max\left(-2, \min\left(3, 0.5(P_E - E_R)\right)\right)$$
- Only bowler-credited wickets count toward `WK`. Run-outs are never credited to the bowler.

### 3. Fielding Points (Non-overlapping per dismissal)
| Event | Points |
|---|---:|
| Catch | 2 |
| Stumping | 3 |
| Run-out (direct hit) | 4 |
| Run-out (assisted) | 3 |
| Verified run-saving | 1 per 5 runs |

### 4. Pressure Multiplier
$$\text{Pressure-Adjusted Contribution} = \text{Base} \times (1 + 0.5\,P)$$
- `P ∈ [0, 1]` is calculated deterministically from match phase (overs progress), wickets lost, and chase RRR − CRR differential.
- Missing context falls back to neutral `P = 0`.

## Format Benchmarks (Defaults)
| Format | Par SR (1st Inn) | Par SR (2nd Inn) | Par Econ |
|---|---:|---:|---:|
| T10 | 150 | 155 | 9.5 |
| T20 | 130 | 132 | 7.5 |
| ODI | 85 | 88 | 5.5 |
| CUSTOM | 120 | 120 | 7.0 |

## Automatic Man of the Match Selection
On match completion (`COMPLETED`):
1. Rank all eligible participating players from both teams descending by unrounded final MVP score.
2. Identify the top three performers.
3. If any winning-team player is in the top three, select the highest-ranked winning-team player.
4. Otherwise, select the overall highest-ranked player.
5. Publish immediately as the official **Man of the Match** (`source: 'SYSTEM'`, descriptor `"System-Generated Award"`). **Admin approval is never required.**

Tie-breaks: unrounded score → wickets → runs → adjusted fielding score. Abandoned or zero-data matches produce `UNAVAILABLE` (never fabricated).

## Optional Admin Override & Integrity
- Authorized tournament admins / platform admins may override the official award to any eligible player from either team with a mandatory reason (≥5 chars) and explicit confirmation.
- The original system-generated winner, score, breakdown, and `formulaVersion` are immutable.
- Every override creates an append-only `ManOfTheMatchAuditLog` event.
- Recalculation never silently replaces an `ADMIN_OVERRIDE` winner.
- Public APIs omit private override reasons, admin identity, and audit history.
