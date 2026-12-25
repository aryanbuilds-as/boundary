import { calculateAggregateNrr, getEffectiveNrrBalls } from './netRunRateService.js';
import { sortStandingsRows } from './pointsTableService.js';

/**
 * Isolated in-memory full points-table simulator.
 * NEVER writes to MongoDB or mutates official standings arrays.
 */
export function simulateHypotheticalMatch({
  currentStandings = [],
  teamId,
  opponentTeamId,
  teamRunsScored = 0,
  teamBallsFaced = 0,
  teamAllOut = false,
  teamQuotaOvers = 20,
  opponentRunsScored = 0,
  opponentBallsFaced = 0,
  opponentAllOut = false,
  opponentQuotaOvers = 20,
  outcome = 'AUTO', // AUTO | TEAM_WIN | OPPONENT_WIN | TIE | NO_RESULT
  pointsSystem = {},
  tieBreakRules = ['POINTS', 'NRR'],
}) {
  const winPts = Number(pointsSystem.win ?? 2);
  const lossPts = Number(pointsSystem.loss ?? 0);
  const tiePts = Number(pointsSystem.tie ?? 1);
  const nrPts = Number(pointsSystem.noResult ?? 1);

  const tId = String(teamId);
  const oId = opponentTeamId ? String(opponentTeamId) : null;

  // Deep clone so official rows are never mutated
  const simRows = currentStandings.map((r) => ({ ...r }));
  const teamRow = simRows.find((r) => String(r.teamId) === tId);
  const oppRow = oId ? simRows.find((r) => String(r.teamId) === oId) : null;

  if (!teamRow) {
    throw new Error('Selected team was not found in the tournament standings.');
  }

  const prevTeamPos = teamRow.position;
  const prevTeamPts = teamRow.points;
  const prevTeamNrrRaw = teamRow.nrrRaw ?? teamRow.nrr ?? 0;

  let resolvedOutcome = outcome;
  if (outcome === 'AUTO') {
    if (teamRunsScored > opponentRunsScored) resolvedOutcome = 'TEAM_WIN';
    else if (opponentRunsScored > teamRunsScored) resolvedOutcome = 'OPPONENT_WIN';
    else resolvedOutcome = 'TIE';
  }

  const teamEffectiveBalls = getEffectiveNrrBalls({
    legalBalls: teamBallsFaced,
    quotaOvers: teamQuotaOvers,
    isAllOut: teamAllOut,
  });
  const oppEffectiveBalls = getEffectiveNrrBalls({
    legalBalls: opponentBallsFaced,
    quotaOvers: opponentQuotaOvers,
    isAllOut: opponentAllOut,
  });

  // Apply match result to team (and opponent when present)
  teamRow.played += 1;
  if (oppRow) oppRow.played += 1;

  if (resolvedOutcome === 'NO_RESULT') {
    teamRow.noResult += 1;
    teamRow.points += nrPts;
    if (oppRow) {
      oppRow.noResult += 1;
      oppRow.points += nrPts;
    }
  } else {
    if (resolvedOutcome === 'TEAM_WIN') {
      teamRow.won += 1;
      teamRow.points += winPts;
      if (oppRow) {
        oppRow.lost += 1;
        oppRow.points += lossPts;
      }
    } else if (resolvedOutcome === 'OPPONENT_WIN') {
      teamRow.lost += 1;
      teamRow.points += lossPts;
      if (oppRow) {
        oppRow.won += 1;
        oppRow.points += winPts;
      }
    } else {
      teamRow.tied += 1;
      teamRow.points += tiePts;
      if (oppRow) {
        oppRow.tied += 1;
        oppRow.points += tiePts;
      }
    }

    // Update NRR aggregates for team
    teamRow.runsScored += Number(teamRunsScored || 0);
    teamRow.ballsFacedForNrr += teamEffectiveBalls;
    teamRow.runsConceded += Number(opponentRunsScored || 0);
    teamRow.ballsBowledForNrr += oppEffectiveBalls;
    const tNrr = calculateAggregateNrr(teamRow);
    Object.assign(teamRow, {
      oversFacedForNrr: tNrr.oversFacedForNrr,
      oversBowledForNrr: tNrr.oversBowledForNrr,
      runRateForRaw: tNrr.runRateForRaw,
      runRateFor: tNrr.runRateFor,
      runRateAgainstRaw: tNrr.runRateAgainstRaw,
      runRateAgainst: tNrr.runRateAgainst,
      nrrRaw: tNrr.nrrRaw,
      nrr: tNrr.nrr,
    });

    // Update NRR aggregates for opponent as well
    if (oppRow) {
      oppRow.runsScored += Number(opponentRunsScored || 0);
      oppRow.ballsFacedForNrr += oppEffectiveBalls;
      oppRow.runsConceded += Number(teamRunsScored || 0);
      oppRow.ballsBowledForNrr += teamEffectiveBalls;
      const oNrr = calculateAggregateNrr(oppRow);
      Object.assign(oppRow, {
        oversFacedForNrr: oNrr.oversFacedForNrr,
        oversBowledForNrr: oNrr.oversBowledForNrr,
        runRateForRaw: oNrr.runRateForRaw,
        runRateFor: oNrr.runRateFor,
        runRateAgainstRaw: oNrr.runRateAgainstRaw,
        runRateAgainst: oNrr.runRateAgainst,
        nrrRaw: oNrr.nrrRaw,
        nrr: oNrr.nrr,
      });
    }
  }

  const projectedTable = sortStandingsRows(simRows, tieBreakRules).map((row) => {
    const oldRow = currentStandings.find((o) => String(o.teamId) === String(row.teamId));
    return {
      ...row,
      previousPosition: oldRow?.position ?? row.position,
      positionChange: (oldRow?.position ?? row.position) - row.position, // + = moved up
    };
  });

  const projectedTeam = projectedTable.find((r) => String(r.teamId) === tId);
  const oldAheadIds = new Set(
    currentStandings.filter((r) => r.position < prevTeamPos).map((r) => String(r.teamId))
  );
  const teamsOvertaken = projectedTable
    .filter((r) => oldAheadIds.has(String(r.teamId)) && r.position > projectedTeam.position)
    .map((r) => ({ teamId: r.teamId, teamName: r.teamName, shortName: r.shortName, newPosition: r.position }));
  const teamsStillAhead = projectedTable
    .filter((r) => r.position < projectedTeam.position)
    .map((r) => ({ teamId: r.teamId, teamName: r.teamName, shortName: r.shortName, position: r.position, points: r.points, nrr: r.nrr }));

  return {
    isSimulation: true,
    outcome: resolvedOutcome,
    tieBreakRules,
    teamSummary: {
      teamId: tId,
      teamName: projectedTeam.teamName,
      currentPosition: prevTeamPos,
      projectedPosition: projectedTeam.position,
      positionMovement: prevTeamPos - projectedTeam.position,
      currentPoints: prevTeamPts,
      projectedPoints: projectedTeam.points,
      currentNrr: Number(prevTeamNrrRaw.toFixed(3)),
      currentNrrRaw: prevTeamNrrRaw,
      projectedNrr: projectedTeam.nrr,
      projectedNrrRaw: projectedTeam.nrrRaw,
      nrrChange: Number((projectedTeam.nrrRaw - prevTeamNrrRaw).toFixed(3)),
      teamsOvertaken,
      teamsStillAhead,
    },
    projectedTable,
  };
}
