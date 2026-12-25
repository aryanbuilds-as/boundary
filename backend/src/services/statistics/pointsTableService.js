import {
  calculateAggregateNrr,
  getEffectiveNrrBalls,
  NRR_CALCULATION_VERSION,
} from './netRunRateService.js';

/**
 * Sorts standings rows using tournament-configured tie-break rules and FULL-PRECISION nrrRaw.
 * Only rounds NRR to 3 decimals for display — never ranks using rounded display values.
 */
export function sortStandingsRows(rows, tieBreakRules = ['POINTS', 'NRR'], headToHead = new Map()) {
  const activeRules = Array.isArray(tieBreakRules) && tieBreakRules.length > 0 ? tieBreakRules : ['POINTS', 'NRR'];

  const sorted = [...rows].sort((a, b) => {
    for (const rule of activeRules) {
      if (rule === 'POINTS' && b.points !== a.points) return b.points - a.points;
      if (rule === 'WINS' && b.won !== a.won) return b.won - a.won;
      if (rule === 'NRR') {
        const diff = (b.nrrRaw ?? b.nrr ?? 0) - (a.nrrRaw ?? a.nrr ?? 0);
        if (Math.abs(diff) > 1e-12) return diff;
      }
      if (rule === 'HEAD_TO_HEAD' && headToHead.size > 0) {
        const key = `${a.teamId}:${b.teamId}`;
        const h2h = headToHead.get(key) || 0;
        if (h2h !== 0) return -h2h;
      }
    }
    if (b.points !== a.points) return b.points - a.points;
    const nrrDiff = (b.nrrRaw ?? b.nrr ?? 0) - (a.nrrRaw ?? a.nrr ?? 0);
    if (Math.abs(nrrDiff) > 1e-12) return nrrDiff;
    // Deterministic documented fallback when every configured criterion is completely equal
    return String(a.teamName || '').localeCompare(String(b.teamName || ''));
  });

  return sorted.map((row, idx) => ({ ...row, position: idx + 1 }));
}

/**
 * Pure deterministic points table and full-precision Net Run Rate (NRR) calculator.
 * Uses full quota of overs when an innings is ALL OUT per competition rules.
 * Excludes super overs (inningsNumber > 2) from ordinary tournament NRR.
 */
export function computePointsTable({
  teams = [],
  matches = [],
  inningsByMatch = new Map(),
  pointsSystem = {},
  tieBreakRules = ['POINTS', 'NRR'],
}) {
  const winPts = Number(pointsSystem.win ?? 2);
  const lossPts = Number(pointsSystem.loss ?? 0);
  const tiePts = Number(pointsSystem.tie ?? 1);
  const nrPts = Number(pointsSystem.noResult ?? 1);

  const table = new Map();
  const headToHead = new Map();

  for (const t of teams) {
    const id = String(t._id || t.teamId);
    table.set(id, {
      teamId: id,
      teamName: t.name || t.teamName || 'Unknown Team',
      shortName: t.shortName || '',
      logoUrl: t.logoUrl || null,
      primaryColor: t.primaryColor || '#0F2544',
      played: 0,
      won: 0,
      lost: 0,
      tied: 0,
      noResult: 0,
      points: 0,
      runsScored: 0,
      ballsFacedForNrr: 0,
      runsConceded: 0,
      ballsBowledForNrr: 0,
      oversFacedForNrr: '0.0',
      oversBowledForNrr: '0.0',
      runRateForRaw: 0,
      runRateFor: 0,
      runRateAgainstRaw: 0,
      runRateAgainst: 0,
      nrrRaw: 0,
      nrr: 0,
      calculationVersion: NRR_CALCULATION_VERSION,
    });
  }

  for (const match of matches) {
    if (!['COMPLETED', 'ABANDONED'].includes(match.status)) continue;
    const teamAId = String(match.teamAId?._id || match.teamAId);
    const teamBId = String(match.teamBId?._id || match.teamBId);
    const rowA = table.get(teamAId);
    const rowB = table.get(teamBId);
    if (!rowA || !rowB) continue;

    rowA.played += 1;
    rowB.played += 1;

    if (match.status === 'ABANDONED' || match.result?.type === 'NO_RESULT' || match.result?.type === 'ABANDONED') {
      rowA.noResult += 1;
      rowB.noResult += 1;
      rowA.points += nrPts;
      rowB.points += nrPts;
      continue;
    }

    if (match.result?.type === 'TIE') {
      rowA.tied += 1;
      rowB.tied += 1;
      rowA.points += tiePts;
      rowB.points += tiePts;
    } else if (match.result?.winnerTeamId) {
      const winnerId = String(match.result.winnerTeamId);
      if (winnerId === teamAId) {
        rowA.won += 1;
        rowA.points += winPts;
        rowB.lost += 1;
        rowB.points += lossPts;
        headToHead.set(`${teamAId}:${teamBId}`, (headToHead.get(`${teamAId}:${teamBId}`) || 0) + 1);
        headToHead.set(`${teamBId}:${teamAId}`, (headToHead.get(`${teamBId}:${teamAId}`) || 0) - 1);
      } else if (winnerId === teamBId) {
        rowB.won += 1;
        rowB.points += winPts;
        rowA.lost += 1;
        rowA.points += lossPts;
        headToHead.set(`${teamBId}:${teamAId}`, (headToHead.get(`${teamBId}:${teamAId}`) || 0) + 1);
        headToHead.set(`${teamAId}:${teamBId}`, (headToHead.get(`${teamAId}:${teamBId}`) || 0) - 1);
      }
    }

    const matchInnings = inningsByMatch.get(String(match._id)) || [];
    for (const inn of matchInnings) {
      if (inn.inningsNumber > 2) continue;
      const batRow = table.get(String(inn.battingTeamId));
      const bowlRow = table.get(String(inn.bowlingTeamId));
      if (!batRow || !bowlRow) continue;

      const isAllOut = inn.completionReason === 'ALL_OUT' || inn.wickets >= (inn.maxWickets ?? 10);
      const quotaOvers = inn.oversLimit || match.oversPerInnings || 20;
      const effectiveBalls = getEffectiveNrrBalls({
        legalBalls: inn.legalBalls,
        quotaOvers,
        isAllOut,
      });

      batRow.runsScored += Number(inn.totalRuns || 0);
      batRow.ballsFacedForNrr += effectiveBalls;

      bowlRow.runsConceded += Number(inn.totalRuns || 0);
      bowlRow.ballsBowledForNrr += effectiveBalls;
    }
  }

  const rows = [];
  for (const row of table.values()) {
    const nrrStats = calculateAggregateNrr({
      runsScored: row.runsScored,
      ballsFacedForNrr: row.ballsFacedForNrr,
      runsConceded: row.runsConceded,
      ballsBowledForNrr: row.ballsBowledForNrr,
    });
    rows.push({
      ...row,
      oversFacedForNrr: nrrStats.oversFacedForNrr,
      oversBowledForNrr: nrrStats.oversBowledForNrr,
      runRateForRaw: nrrStats.runRateForRaw,
      runRateFor: nrrStats.runRateFor,
      runRateAgainstRaw: nrrStats.runRateAgainstRaw,
      runRateAgainst: nrrStats.runRateAgainst,
      nrrRaw: nrrStats.nrrRaw,
      nrr: nrrStats.nrr,
    });
  }

  return sortStandingsRows(rows, tieBreakRules, headToHead);
}
