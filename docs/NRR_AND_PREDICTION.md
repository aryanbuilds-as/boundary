# Net Run Rate (NRR) & Prediction Engine

Implemented across:
- `backend/src/services/statistics/netRunRateService.js`
- `backend/src/services/statistics/pointsTableService.js`
- `backend/src/services/statistics/tournamentRankingSimulationService.js`
- `backend/src/services/statistics/nrrPredictionService.js`
- `backend/src/routes/nrrRoutes.js`

## Rules & Assumptions
1. **Aggregate Formula:** `NRR = (Aggregate Runs Scored ÷ Aggregate Overs Faced) − (Aggregate Runs Conceded ÷ Aggregate Overs Bowled)`. Individual match NRRs are never averaged.
2. **Integer Legal Balls:** Overs are stored and calculated strictly as integer legal balls; cricket notation (`19.3` = 19 overs, 3 balls) is never parsed as a decimal number.
3. **All-Out Quota:** When an innings ends `ALL_OUT` (`completionReason === 'ALL_OUT'` or `wickets >= maxWickets`), the full allotted/revised quota of overs is used.
4. **Successful Chases:** Actual legal balls faced are used.
5. **Super Overs:** Excluded (`inningsNumber > 2`) from ordinary tournament NRR.
6. **Full-Precision Ranking:** Official and simulated rankings compare full-precision `nrrRaw`; values are rounded to 3 decimal places for display only.
7. **Tie-Break Order:** Uses each tournament's configured `pointsSystem` and `tieBreakRules` (`POINTS`, `WINS`, `NRR`, `HEAD_TO_HEAD`). Final deterministic fallback when every configured criterion is completely equal is alphabetical team name.
8. **Simulation Isolation:** All calculator, chase, batting-first, and live scenario endpoints are strictly read-only and never mutate official database records.
9. **Legal-Ball Search:** Chase prediction searches every integer legal ball from `max(1, currentLegalBalls + 1)` up to `oversQuota * 6`, distinguishing *latest winning chase* from *latest qualifying chase*.
