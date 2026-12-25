import { ballsToOversString, calculateRunRate } from '../../utils/overs.js';
import { simulateHypotheticalMatch } from './tournamentRankingSimulationService.js';

/**
 * Resolves the numeric target position from a prediction goal.
 * - IMPROVE_NRR: NRR > current NRR
 * - OVERTAKE_NEXT: position < current position (if already #1, stay #1)
 * - REACH_POSITION: position <= targetPosition (e.g. 1, 2, 3)
 * - OVERTAKE_TEAM: rank ahead of targetTeamId
 */
function meetsGoal({ sim, goalType, targetPosition, targetTeamId, currentNrrRaw, currentPosition }) {
  const ts = sim.teamSummary;
  if (goalType === 'IMPROVE_NRR') {
    return ts.projectedNrrRaw > currentNrrRaw + 1e-12;
  }
  if (goalType === 'OVERTAKE_NEXT') {
    return currentPosition <= 1 ? ts.projectedPosition === 1 : ts.projectedPosition < currentPosition;
  }
  if (goalType === 'OVERTAKE_TEAM' && targetTeamId) {
    const opp = sim.projectedTable.find((r) => String(r.teamId) === String(targetTeamId));
    if (!opp) return false;
    return ts.projectedPosition < opp.position;
  }
  if (goalType === 'REACH_POSITION') {
    const pos = Math.max(1, Number(targetPosition) || 1);
    return ts.projectedPosition <= pos;
  }
  return ts.projectedPosition < currentPosition;
}

/**
 * Chase-a-target NRR Prediction Engine.
 * Searches EVERY integer legal ball from minBall (max(1, currentBalls + 1)) up to totalQuotaBalls.
 * Never searches decimal overs. Never mutates official standings.
 */
export function predictChaseScenarios({
  currentStandings = [],
  teamId,
  opponentTeamId = null,
  targetRuns,
  oversQuota = 20,
  currentRuns = 0,
  currentLegalBalls = 0,
  opponentFirstInningsAllOut = false,
  goalType = 'OVERTAKE_NEXT', // IMPROVE_NRR | OVERTAKE_NEXT | REACH_POSITION | OVERTAKE_TEAM
  targetPosition = 1,
  targetTeamId = null,
  pointsSystem = {},
  tieBreakRules = ['POINTS', 'NRR'],
}) {
  const teamRow = currentStandings.find((r) => String(r.teamId) === String(teamId));
  if (!teamRow) throw new Error('Selected team not found in tournament standings.');

  const totalBalls = Math.max(1, Math.round(Number(oversQuota) * 6));
  const oppScore = Math.max(0, Number(targetRuns) - 1);
  const runsNeeded = Math.max(0, Number(targetRuns) - Number(currentRuns || 0));
  const ballsRemaining = Math.max(0, totalBalls - Math.floor(Number(currentLegalBalls) || 0));
  const requiredRunRate = ballsRemaining > 0 && runsNeeded > 0 ? calculateRunRate(runsNeeded, ballsRemaining) : 0;

  const minBall = Math.min(totalBalls, Math.max(1, Math.floor(Number(currentLegalBalls) || 0) + (runsNeeded > 0 ? 1 : 0)));
  const currentNrrRaw = teamRow.nrrRaw ?? teamRow.nrr ?? 0;

  let latestQualifying = null;
  let latestWinning = null;
  const allPoints = [];

  for (let ball = minBall; ball <= totalBalls; ball += 1) {
    const sim = simulateHypotheticalMatch({
      currentStandings,
      teamId,
      opponentTeamId,
      teamRunsScored: Number(targetRuns),
      teamBallsFaced: ball,
      teamAllOut: false,
      teamQuotaOvers: oversQuota,
      opponentRunsScored: oppScore,
      opponentBallsFaced: totalBalls,
      opponentAllOut: opponentFirstInningsAllOut,
      opponentQuotaOvers: oversQuota,
      outcome: 'TEAM_WIN',
      pointsSystem,
      tieBreakRules,
    });

    const qualifies = meetsGoal({
      sim,
      goalType,
      targetPosition,
      targetTeamId,
      currentNrrRaw,
      currentPosition: teamRow.position,
    });

    const entry = {
      ballsFaced: ball,
      overs: ballsToOversString(ball),
      projectedNrr: sim.teamSummary.projectedNrr,
      projectedNrrRaw: sim.teamSummary.projectedNrrRaw,
      projectedPosition: sim.teamSummary.projectedPosition,
      projectedPoints: sim.teamSummary.projectedPoints,
      positionMovement: sim.teamSummary.positionMovement,
      qualifies,
      sim,
    };
    allPoints.push(entry);
    latestWinning = entry;
    if (qualifies) latestQualifying = entry;
  }

  // Pick a clean compact scenario table (Faster, Middle, Latest Qualifying / Latest Winning)
  const samples = [];
  if (allPoints.length > 0) {
    const fastest = allPoints[0];
    const mid = allPoints[Math.floor((allPoints.length - 1) / 2)];
    samples.push({ label: 'Fastest legal chase', ...stripSim(fastest) });
    if (mid && mid.ballsFaced !== fastest.ballsFaced) {
      samples.push({ label: 'Middle scenario', ...stripSim(mid) });
    }
    if (latestQualifying && !samples.some((s) => s.ballsFaced === latestQualifying.ballsFaced)) {
      samples.push({ label: 'Latest qualifying chase', ...stripSim(latestQualifying) });
    } else if (latestWinning && !samples.some((s) => s.ballsFaced === latestWinning.ballsFaced)) {
      samples.push({ label: 'Latest winning chase', ...stripSim(latestWinning) });
    }
  }

  // Downsample curve for lightweight charting (max ~25 points)
  const step = Math.max(1, Math.floor(allPoints.length / 25));
  const chartSeries = allPoints
    .filter((_, idx) => idx === 0 || idx === allPoints.length - 1 || idx % step === 0)
    .map((p) => ({
      balls: p.ballsFaced,
      overs: p.overs,
      projectedNrr: p.projectedNrr,
      projectedPosition: p.projectedPosition,
      qualifies: p.qualifies,
    }));

  const achievable = Boolean(latestQualifying);
  let explanation = '';
  if (achievable) {
    explanation = `To meet your goal, ${teamRow.teamName} must chase ${targetRuns} within ${latestQualifying.overs} overs (${latestQualifying.ballsFaced} legal balls), achieving a projected NRR of ${latestQualifying.projectedNrr >= 0 ? '+' : ''}${latestQualifying.projectedNrr.toFixed(3)} and position #${latestQualifying.projectedPosition}.`;
  } else if (allPoints.length === 0) {
    explanation = 'No remaining legal balls available in this scenario.';
  } else {
    const best = allPoints[0];
    explanation = `Even winning off the earliest possible ball (${best.overs} ov, projected NRR ${best.projectedNrr >= 0 ? '+' : ''}${best.projectedNrr.toFixed(3)}, #${best.projectedPosition}) does not meet the selected goal under current tournament points and tie-break rules.`;
  }

  return {
    isSimulation: true,
    mode: 'CHASE',
    goalType,
    targetPosition: goalType === 'REACH_POSITION' ? targetPosition : null,
    targetTeamId: goalType === 'OVERTAKE_TEAM' ? targetTeamId : null,
    inputs: {
      targetRuns: Number(targetRuns),
      oversQuota: Number(oversQuota),
      currentRuns: Number(currentRuns || 0),
      currentLegalBalls: Math.floor(Number(currentLegalBalls) || 0),
      runsNeeded,
      ballsRemaining,
      requiredRunRate,
    },
    achievable,
    explanation,
    latestWinningChase: latestWinning ? stripSim(latestWinning) : null,
    latestQualifyingChase: latestQualifying ? stripSim(latestQualifying) : null,
    scenarios: samples,
    chartSeries,
    bestSimulation: (latestQualifying || latestWinning)?.sim || null,
    tieBreakRules,
  };
}

/**
 * Batting-first NRR Prediction Engine.
 * Evaluates a range of hypothetical opponent chase scores (assuming full quota overs for opponent
 * when defending/restricting) and identifies the maximum opponent score allowed to achieve the goal.
 */
export function predictBattingFirstScenarios({
  currentStandings = [],
  teamId,
  opponentTeamId = null,
  oversQuota = 20,
  firstInningsScore,
  teamAllOut = false,
  opponentAllOut = false,
  goalType = 'OVERTAKE_NEXT',
  targetPosition = 1,
  targetTeamId = null,
  pointsSystem = {},
  tieBreakRules = ['POINTS', 'NRR'],
}) {
  const teamRow = currentStandings.find((r) => String(r.teamId) === String(teamId));
  if (!teamRow) throw new Error('Selected team not found in tournament standings.');

  const totalBalls = Math.max(1, Math.round(Number(oversQuota) * 6));
  const score = Math.max(1, Number(firstInningsScore) || 1);
  const currentNrrRaw = teamRow.nrrRaw ?? teamRow.nrr ?? 0;

  let maxOpponentScoreQualifying = null;
  const all = [];

  for (let oppScore = 0; oppScore < score; oppScore += 1) {
    const sim = simulateHypotheticalMatch({
      currentStandings,
      teamId,
      opponentTeamId,
      teamRunsScored: score,
      teamBallsFaced: totalBalls,
      teamAllOut,
      teamQuotaOvers: oversQuota,
      opponentRunsScored: oppScore,
      opponentBallsFaced: totalBalls,
      opponentAllOut,
      opponentQuotaOvers: oversQuota,
      outcome: 'TEAM_WIN',
      pointsSystem,
      tieBreakRules,
    });

    const qualifies = meetsGoal({
      sim,
      goalType,
      targetPosition,
      targetTeamId,
      currentNrrRaw,
      currentPosition: teamRow.position,
    });

    const entry = {
      opponentScore: oppScore,
      winMarginRuns: score - oppScore,
      projectedNrr: sim.teamSummary.projectedNrr,
      projectedNrrRaw: sim.teamSummary.projectedNrrRaw,
      projectedPosition: sim.teamSummary.projectedPosition,
      projectedPoints: sim.teamSummary.projectedPoints,
      positionMovement: sim.teamSummary.positionMovement,
      qualifies,
      sim,
    };
    all.push(entry);
    if (qualifies) maxOpponentScoreQualifying = entry;
  }

  const samples = [];
  if (all.length > 0) {
    const bigWin = all[Math.floor(all.length * 0.25)];
    const midWin = all[Math.floor(all.length * 0.6)];
    const closeWin = all[all.length - 1];
    if (bigWin) samples.push({ label: 'Dominant win', ...stripSim(bigWin) });
    if (midWin) samples.push({ label: 'Moderate win', ...stripSim(midWin) });
    if (maxOpponentScoreQualifying && !samples.some((s) => s.opponentScore === maxOpponentScoreQualifying.opponentScore)) {
      samples.push({ label: 'Minimum winning margin for goal', ...stripSim(maxOpponentScoreQualifying) });
    } else if (closeWin && !samples.some((s) => s.opponentScore === closeWin.opponentScore)) {
      samples.push({ label: 'Narrow win (1 run)', ...stripSim(closeWin) });
    }
  }

  const step = Math.max(1, Math.floor(all.length / 25));
  const chartSeries = all
    .filter((_, idx) => idx === 0 || idx === all.length - 1 || idx % step === 0)
    .map((p) => ({
      opponentScore: p.opponentScore,
      winMarginRuns: p.winMarginRuns,
      projectedNrr: p.projectedNrr,
      projectedPosition: p.projectedPosition,
      qualifies: p.qualifies,
    }));

  const achievable = Boolean(maxOpponentScoreQualifying);
  const explanation = achievable
    ? `Scoring ${score} in ${oversQuota} ov, ${teamRow.teamName} must restrict the opponent to ${maxOpponentScoreQualifying.opponentScore} or fewer (win by at least ${maxOpponentScoreQualifying.winMarginRuns} runs) to reach #${maxOpponentScoreQualifying.projectedPosition} (NRR ${maxOpponentScoreQualifying.projectedNrr >= 0 ? '+' : ''}${maxOpponentScoreQualifying.projectedNrr.toFixed(3)}).`
    : `Even restricting the opponent to 0 runs after scoring ${score} does not achieve the selected ranking goal under current points and tie-break rules.`;

  return {
    isSimulation: true,
    mode: 'BATTING_FIRST',
    goalType,
    inputs: {
      firstInningsScore: score,
      oversQuota: Number(oversQuota),
      teamAllOut,
      opponentAllOut,
    },
    achievable,
    explanation,
    maxOpponentScoreQualifying: maxOpponentScoreQualifying ? stripSim(maxOpponentScoreQualifying) : null,
    scenarios: samples,
    chartSeries,
    bestSimulation: (maxOpponentScoreQualifying || all[all.length - 1])?.sim || null,
    tieBreakRules,
  };
}

function stripSim(entry) {
  const { sim, ...rest } = entry;
  return rest;
}
