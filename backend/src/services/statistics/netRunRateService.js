import { ballsToOversString } from '../../utils/overs.js';

export const NRR_CALCULATION_VERSION = '1.0';

/**
 * Computes effective legal balls for NRR per competition rules:
 * - All-out innings ALWAYS uses full allotted/revised quota of overs.
 * - Completed / successful chase / shortened innings uses actual legal balls faced (capped at quota if positive).
 * - Super overs are excluded by caller before invoking this helper.
 */
export function getEffectiveNrrBalls({ legalBalls = 0, quotaOvers = 20, isAllOut = false }) {
  const fullQuotaBalls = Math.max(1, Math.round(Number(quotaOvers) * 6));
  if (isAllOut) return fullQuotaBalls;
  const safeBalls = Math.max(0, Math.floor(Number(legalBalls) || 0));
  return safeBalls;
}

/**
 * Calculates full-precision aggregate Net Run Rate from integer balls and runs.
 * NEVER averages individual match NRRs and NEVER parses overs strings as decimals.
 */
export function calculateAggregateNrr({
  runsScored = 0,
  ballsFacedForNrr = 0,
  runsConceded = 0,
  ballsBowledForNrr = 0,
}) {
  const rFor = Math.max(0, Number(runsScored) || 0);
  const bFor = Math.max(0, Math.floor(Number(ballsFacedForNrr) || 0));
  const rAgainst = Math.max(0, Number(runsConceded) || 0);
  const bAgainst = Math.max(0, Math.floor(Number(ballsBowledForNrr) || 0));

  const runRateForRaw = bFor > 0 ? (rFor * 6) / bFor : 0;
  const runRateAgainstRaw = bAgainst > 0 ? (rAgainst * 6) / bAgainst : 0;
  const nrrRaw = bFor > 0 && bAgainst > 0 ? runRateForRaw - runRateAgainstRaw : 0;

  return {
    runsScored: rFor,
    ballsFacedForNrr: bFor,
    oversFacedForNrr: ballsToOversString(bFor),
    runsConceded: rAgainst,
    ballsBowledForNrr: bAgainst,
    oversBowledForNrr: ballsToOversString(bAgainst),
    runRateForRaw,
    runRateFor: Number(runRateForRaw.toFixed(3)),
    runRateAgainstRaw,
    runRateAgainst: Number(runRateAgainstRaw.toFixed(3)),
    nrrRaw,
    nrr: Number(nrrRaw.toFixed(3)),
    calculationVersion: NRR_CALCULATION_VERSION,
  };
}

/**
 * Calculates a single hypothetical match's NRR contribution for both teams
 * without mutating any official record.
 */
export function computeManualMatchNrr({
  existing = null,
  quotaOvers = 20,
  teamRunsScored = 0,
  teamBallsFaced = 0,
  teamAllOut = false,
  teamRevisedQuotaOvers = null,
  opponentRunsScored = 0,
  opponentBallsFaced = 0,
  opponentAllOut = false,
  opponentRevisedQuotaOvers = null,
}) {
  const teamQuota = teamRevisedQuotaOvers || quotaOvers;
  const oppQuota = opponentRevisedQuotaOvers || quotaOvers;

  const teamEffectiveBalls = getEffectiveNrrBalls({
    legalBalls: teamBallsFaced,
    quotaOvers: teamQuota,
    isAllOut: teamAllOut,
  });
  const oppEffectiveBalls = getEffectiveNrrBalls({
    legalBalls: opponentBallsFaced,
    quotaOvers: oppQuota,
    isAllOut: opponentAllOut,
  });

  const before = calculateAggregateNrr(existing || {});
  const after = calculateAggregateNrr({
    runsScored: before.runsScored + Number(teamRunsScored || 0),
    ballsFacedForNrr: before.ballsFacedForNrr + teamEffectiveBalls,
    runsConceded: before.runsConceded + Number(opponentRunsScored || 0),
    ballsBowledForNrr: before.ballsBowledForNrr + oppEffectiveBalls,
  });

  const matchNrr = calculateAggregateNrr({
    runsScored: Number(teamRunsScored || 0),
    ballsFacedForNrr: teamEffectiveBalls,
    runsConceded: Number(opponentRunsScored || 0),
    ballsBowledForNrr: oppEffectiveBalls,
  });

  return {
    before,
    matchContribution: {
      teamRunsScored: Number(teamRunsScored || 0),
      teamBallsFacedActual: Math.max(0, Math.floor(Number(teamBallsFaced) || 0)),
      teamBallsUsedForNrr: teamEffectiveBalls,
      teamAllOut: Boolean(teamAllOut),
      teamQuotaUsedOvers: teamQuota,
      opponentRunsScored: Number(opponentRunsScored || 0),
      opponentBallsFacedActual: Math.max(0, Math.floor(Number(opponentBallsFaced) || 0)),
      opponentBallsUsedForNrr: oppEffectiveBalls,
      opponentAllOut: Boolean(opponentAllOut),
      opponentQuotaUsedOvers: oppQuota,
      matchNrr: matchNrr.nrr,
      matchNrrRaw: matchNrr.nrrRaw,
    },
    after,
    nrrChangeRaw: after.nrrRaw - before.nrrRaw,
    nrrChange: Number((after.nrrRaw - before.nrrRaw).toFixed(3)),
    isSimulation: true,
    calculationVersion: NRR_CALCULATION_VERSION,
  };
}
