import { calculateEconomy, calculateStrikeRate } from '../../utils/overs.js';

export const MVP_FORMULA_VERSION = '1.0';

/**
 * Default configurable benchmarks per format (NOT ICC or CricHeroes formulas).
 */
export const DEFAULT_FORMAT_BENCHMARKS = {
  T10: { format: 'T10', parStrikeRateFirstInnings: 150, parStrikeRateSecondInnings: 155, parEconomyRate: 9.5 },
  T20: { format: 'T20', parStrikeRateFirstInnings: 130, parStrikeRateSecondInnings: 132, parEconomyRate: 7.5 },
  ODI: { format: 'ODI', parStrikeRateFirstInnings: 85, parStrikeRateSecondInnings: 88, parEconomyRate: 5.5 },
  CUSTOM: { format: 'CUSTOM', parStrikeRateFirstInnings: 120, parStrikeRateSecondInnings: 120, parEconomyRate: 7.0 },
};

export function resolveFormatBenchmarks(format = 'T20', customBenchmarks = null) {
  const base = DEFAULT_FORMAT_BENCHMARKS[format] || DEFAULT_FORMAT_BENCHMARKS.CUSTOM;
  if (!customBenchmarks) return { ...base };
  return {
    format,
    parStrikeRateFirstInnings: Number(customBenchmarks.parStrikeRateFirstInnings ?? base.parStrikeRateFirstInnings),
    parStrikeRateSecondInnings: Number(customBenchmarks.parStrikeRateSecondInnings ?? base.parStrikeRateSecondInnings),
    parEconomyRate: Number(customBenchmarks.parEconomyRate ?? base.parEconomyRate),
  };
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function round2(n) {
  return Number((Number(n) || 0).toFixed(2));
}

/**
 * Deterministic Pressure Index P in [0, 1] from ball-by-ball context.
 * Returns 0 (neutral) when required context data is missing.
 */
export function computeDeliveryPressureIndex(contextBefore = null) {
  if (!contextBefore || !contextBefore.oversLimit || contextBefore.oversLimit <= 0) {
    return 0;
  }

  const totalBalls = contextBefore.oversLimit * 6;
  const legalBalls = Math.max(0, Number(contextBefore.legalBalls || 0));
  const wicketsLost = Math.max(0, Number(contextBefore.wickets || 0));
  const runs = Math.max(0, Number(contextBefore.runs || 0));
  const targetRuns = contextBefore.targetRuns !== null && contextBefore.targetRuns !== undefined
    ? Number(contextBefore.targetRuns)
    : null;

  const ballsRemaining = Math.max(0, totalBalls - legalBalls);
  const progress = clamp(legalBalls / totalBalls, 0, 1);

  // Phase pressure: death overs higher than middle, powerplay baseline
  const phasePressure = progress >= 0.7 ? 0.45 : progress >= 0.35 ? 0.25 : 0.15;

  // Wicket pressure: losing more wickets increases pressure
  const wicketPressure = clamp(wicketsLost / 10, 0, 1) * 0.35;

  let chasePressure = 0;
  if (targetRuns !== null && targetRuns > 0 && ballsRemaining > 0) {
    const runsNeeded = Math.max(0, targetRuns - runs);
    const rrr = (runsNeeded * 6) / ballsRemaining;
    const crr = legalBalls > 0 ? (runs * 6) / legalBalls : 0;
    const diff = rrr - crr;
    // Close or demanding chase increases pressure
    chasePressure = clamp((diff + 1.5) / 8, 0, 0.4);
  } else if (targetRuns === null) {
    // First innings setting score pressure modest & deterministic
    chasePressure = progress >= 0.75 ? 0.15 : 0.05;
  }

  return round2(clamp(phasePressure + wicketPressure + chasePressure, 0, 1));
}

/**
 * Pure deterministic calculation of Cricket MVP Formula v1.0 for a single match.
 * Accepts innings records + active (non-undone) deliveries + player/team metadata.
 *
 * Returns calculation object containing every participating player's breakdown,
 * pressure index/multiplier, top 3, and system-generated winner (when completed).
 */
export function calculateMatchMvp({
  matchStatus = 'LIVE',
  format = 'T20',
  customBenchmarks = null,
  winningTeamId = null,
  innings = [],
  deliveries = [],
  playerMetaMap = {},
  teamMetaMap = {},
  eligiblePlayerIds = [],
}) {
  const benchmarks = resolveFormatBenchmarks(format, customBenchmarks);
  const activeDeliveries = deliveries
    .filter((d) => !d.isUndone)
    .sort((a, b) => a.sequenceNumber - b.sequenceNumber);

  // Map inningsId -> innings metadata
  const inningsMap = new Map();
  for (const inn of innings) {
    inningsMap.set(String(inn._id || inn.inningsNumber), inn);
  }

  const players = new Map();

  function ensurePlayer(pid, fallbackTeamId = null) {
    const id = String(pid);
    if (!players.has(id)) {
      const meta = playerMetaMap[id] || {};
      const teamId = fallbackTeamId ? String(fallbackTeamId) : (meta.teamId ? String(meta.teamId) : null);
      players.set(id, {
        playerId: id,
        fullName: meta.fullName || 'Unknown Player',
        photoUrl: meta.photoUrl || null,
        teamId,
        teamName: teamId ? (teamMetaMap[teamId]?.name || '') : '',
        teamShortName: teamId ? (teamMetaMap[teamId]?.shortName || '') : '',
        // Raw stats
        batting: { runs: 0, balls: 0, fours: 0, sixes: 0, strikeRate: 0, inningsNumber: 1 },
        bowling: { wickets: 0, legalBalls: 0, dots: 0, maidens: 0, runsConceded: 0, economy: 0 },
        fielding: { catches: 0, stumpings: 0, runOutsDirect: 0, runOutsAssisted: 0, runsSaved: 0 },
        pressure: {
          battingSum: 0, battingCount: 0,
          bowlingSum: 0, bowlingCount: 0,
          fieldingSum: 0, fieldingCount: 0,
        },
        _overBowlerRuns: new Map(), // key: inningsId:overNumber
        _countedDismissals: new Set(),
      });
    }
    return players.get(id);
  }

  // Ensure explicitly eligible players from Playing XIs exist even with 0 stats
  for (const entry of eligiblePlayerIds) {
    if (typeof entry === 'object' && entry.playerId) {
      ensurePlayer(entry.playerId, entry.teamId);
    } else {
      ensurePlayer(entry);
    }
  }

  // Accumulate raw batting, bowling, fielding & pressure context from accepted deliveries
  for (const d of activeDeliveries) {
    const innKey = String(d.inningsId || d.inningsNumber || '1');
    const inn = inningsMap.get(innKey);
    const inningsNumber = inn?.inningsNumber || 1;
    const battingTeamId = inn?.battingTeamId ? String(inn.battingTeamId) : null;
    const bowlingTeamId = inn?.bowlingTeamId ? String(inn.bowlingTeamId) : null;

    const ex = d.extras || {};
    const exWide = Number(ex.wide || 0);
    const exNoBall = Number(ex.noBall || 0);
    const exBye = Number(ex.bye || 0);
    const exLegBye = Number(ex.legBye || 0);
    const batRuns = Number(d.batterRuns || 0);
    const overthrows = Number(d.overthrowRuns || 0);

    const pIndex = computeDeliveryPressureIndex(d.contextBefore);

    // Striker batting contribution
    const striker = ensurePlayer(d.strikerId, battingTeamId);
    ensurePlayer(d.nonStrikerId, battingTeamId);
    if (exWide === 0) {
      striker.batting.balls += 1;
      striker.batting.runs += batRuns + (exBye === 0 && exLegBye === 0 ? overthrows : 0);
      if (d.isBoundaryFour) striker.batting.fours += 1;
      if (d.isBoundarySix) striker.batting.sixes += 1;
      striker.batting.inningsNumber = inningsNumber;
      striker.pressure.battingSum += pIndex;
      striker.pressure.battingCount += 1;
    }

    // Bowler contribution
    const bowler = ensurePlayer(d.bowlerId, bowlingTeamId);
    const bowlerRunsThisBall = batRuns + (exBye === 0 && exLegBye === 0 ? overthrows : 0) + exWide + exNoBall;
    bowler.bowling.runsConceded += bowlerRunsThisBall;

    const overKey = `${innKey}:${d.overNumber}`;
    if (!bowler._overBowlerRuns.has(overKey)) {
      bowler._overBowlerRuns.set(overKey, { legalBalls: 0, runs: 0 });
    }
    const overStat = bowler._overBowlerRuns.get(overKey);
    overStat.runs += bowlerRunsThisBall;

    if (d.isLegalDelivery) {
      bowler.bowling.legalBalls += 1;
      overStat.legalBalls += 1;
      if (bowlerRunsThisBall === 0) {
        bowler.bowling.dots += 1;
      }
      bowler.pressure.bowlingSum += pIndex;
      bowler.pressure.bowlingCount += 1;
    }

    // Wicket & Fielding (NO overlapping points per dismissal!)
    if (d.wicket && d.wicket.type) {
      const w = d.wicket;
      const dismissalKey = `${innKey}:${d.sequenceNumber}:${w.dismissedPlayerId}`;
      if (w.bowlerCreditedWicket) {
        bowler.bowling.wickets += 1;
      }
      if (w.type === 'CAUGHT' && w.fielderId) {
        const f = ensurePlayer(w.fielderId, bowlingTeamId);
        if (!f._countedDismissals.has(dismissalKey)) {
          f._countedDismissals.add(dismissalKey);
          f.fielding.catches += 1;
          f.pressure.fieldingSum += pIndex;
          f.pressure.fieldingCount += 1;
        }
      } else if (w.type === 'STUMPED' && w.fielderId) {
        const f = ensurePlayer(w.fielderId, bowlingTeamId);
        if (!f._countedDismissals.has(dismissalKey)) {
          f._countedDismissals.add(dismissalKey);
          f.fielding.stumpings += 1;
          f.pressure.fieldingSum += pIndex;
          f.pressure.fieldingCount += 1;
        }
      } else if (w.type === 'RUN_OUT' && w.fielderId) {
        if (w.assistingFielderId && String(w.assistingFielderId) !== String(w.fielderId)) {
          // Assisted run-out: credit assisting/primary once each, no direct-hit bonus
          const f1 = ensurePlayer(w.fielderId, bowlingTeamId);
          const f2 = ensurePlayer(w.assistingFielderId, bowlingTeamId);
          if (!f1._countedDismissals.has(dismissalKey)) {
            f1._countedDismissals.add(dismissalKey);
            f1.fielding.runOutsAssisted += 1;
            f1.pressure.fieldingSum += pIndex;
            f1.pressure.fieldingCount += 1;
          }
          if (!f2._countedDismissals.has(dismissalKey)) {
            f2._countedDismissals.add(dismissalKey);
            f2.fielding.runOutsAssisted += 1;
            f2.pressure.fieldingSum += pIndex;
            f2.pressure.fieldingCount += 1;
          }
        } else if (w.isDirectHit) {
          const f = ensurePlayer(w.fielderId, bowlingTeamId);
          if (!f._countedDismissals.has(dismissalKey)) {
            f._countedDismissals.add(dismissalKey);
            f.fielding.runOutsDirect += 1;
            f.pressure.fieldingSum += pIndex;
            f.pressure.fieldingCount += 1;
          }
        } else {
          const f = ensurePlayer(w.fielderId, bowlingTeamId);
          if (!f._countedDismissals.has(dismissalKey)) {
            f._countedDismissals.add(dismissalKey);
            f.fielding.runOutsAssisted += 1;
            f.pressure.fieldingSum += pIndex;
            f.pressure.fieldingCount += 1;
          }
        }
      }
    }

    // Verified run-saving contributions ONLY
    if (d.runSaved && d.runSaved.verified && d.runSaved.fielderId && Number(d.runSaved.runs) > 0) {
      const f = ensurePlayer(d.runSaved.fielderId, bowlingTeamId);
      f.fielding.runsSaved += Number(d.runSaved.runs);
      f.pressure.fieldingSum += pIndex;
      f.pressure.fieldingCount += 1;
    }
  }

  // Convert accumulated stats into Formula v1.0 scores
  const playerScores = [];
  for (const p of players.values()) {
    // Finalize maidens
    let maidens = 0;
    for (const ov of p._overBowlerRuns.values()) {
      if (ov.legalBalls === 6 && ov.runs === 0) maidens += 1;
    }
    p.bowling.maidens = maidens;

    // A. Batting points: B = R/10 + 0.25*(4s) + 0.5*(6s) + S
    const parSR = p.batting.inningsNumber === 2
      ? benchmarks.parStrikeRateSecondInnings
      : benchmarks.parStrikeRateFirstInnings;
    const sr = calculateStrikeRate(p.batting.runs, p.batting.balls);
    p.batting.strikeRate = sr;
    const srBonus = p.batting.balls > 0 ? clamp((sr - parSR) / 10, 0, 3) : 0;
    const battingBase = p.batting.balls > 0
      ? (p.batting.runs / 10) + (0.25 * p.batting.fours) + (0.5 * p.batting.sixes) + srBonus
      : 0;

    // B. Bowling points: W = 3.5*WK + 0.05*D + 2*M + E
    const econ = calculateEconomy(p.bowling.runsConceded, p.bowling.legalBalls);
    p.bowling.economy = econ;
    const econBonus = p.bowling.legalBalls > 0
      ? clamp(0.5 * (benchmarks.parEconomyRate - econ), -2, 3)
      : 0;
    const bowlingBase = (p.bowling.legalBalls > 0 || p.bowling.wickets > 0)
      ? Math.max(0, (3.5 * p.bowling.wickets) + (0.05 * p.bowling.dots) + (2 * p.bowling.maidens) + econBonus)
      : 0;

    // C. Fielding points
    const fieldingBase =
      (2 * p.fielding.catches) +
      (3 * p.fielding.stumpings) +
      (4 * p.fielding.runOutsDirect) +
      (3 * p.fielding.runOutsAssisted) +
      Math.floor(p.fielding.runsSaved / 5);

    // D. Pressure-adjusted contributions: Base * (1 + 0.5 * P)
    const batP = p.pressure.battingCount > 0 ? clamp(p.pressure.battingSum / p.pressure.battingCount, 0, 1) : 0;
    const bowlP = p.pressure.bowlingCount > 0 ? clamp(p.pressure.bowlingSum / p.pressure.bowlingCount, 0, 1) : 0;
    const fieldP = p.pressure.fieldingCount > 0 ? clamp(p.pressure.fieldingSum / p.pressure.fieldingCount, 0, 1) : 0;

    const battingAdjusted = battingBase * (1 + 0.5 * batP);
    const bowlingAdjusted = bowlingBase * (1 + 0.5 * bowlP);
    const fieldingAdjusted = fieldingBase * (1 + 0.5 * fieldP);

    const baseTotal = battingBase + bowlingBase + fieldingBase;
    const total = battingAdjusted + bowlingAdjusted + fieldingAdjusted;

    playerScores.push({
      playerId: p.playerId,
      fullName: p.fullName,
      photoUrl: p.photoUrl,
      teamId: p.teamId,
      teamName: p.teamName,
      teamShortName: p.teamShortName,
      batting: p.batting,
      bowling: p.bowling,
      fielding: p.fielding,
      components: {
        battingBase: round2(battingBase),
        strikeRateBonus: round2(srBonus),
        bowlingBase: round2(bowlingBase),
        economyBonus: round2(econBonus),
        fieldingBase: round2(fieldingBase),
        baseTotal: round2(baseTotal),
        battingPressureIndex: round2(batP),
        bowlingPressureIndex: round2(bowlP),
        fieldingPressureIndex: round2(fieldP),
        battingAdjusted: round2(battingAdjusted),
        bowlingAdjusted: round2(bowlingAdjusted),
        fieldingAdjusted: round2(fieldingAdjusted),
        pressureBonus: round2(total - baseTotal),
      },
      _rawTotal: total,
      finalScore: round2(total),
    });
  }

  // Deterministic ranking:
  // 1. Unrounded total score descending
  // 2. Wickets descending
  // 3. Runs descending
  // 4. Fielding contribution descending
  // 5. Alphabetical playerId as last-resort stable ordering (flagged as tie if stats identical)
  playerScores.sort((a, b) => {
    if (Math.abs(b._rawTotal - a._rawTotal) > 1e-6) return b._rawTotal - a._rawTotal;
    if (b.bowling.wickets !== a.bowling.wickets) return b.bowling.wickets - a.bowling.wickets;
    if (b.batting.runs !== a.batting.runs) return b.batting.runs - a.batting.runs;
    if (b.components.fieldingAdjusted !== a.components.fieldingAdjusted) {
      return b.components.fieldingAdjusted - a.components.fieldingAdjusted;
    }
    return a.playerId.localeCompare(b.playerId);
  });

  // Assign ranks (shared rank when exact raw scores tie)
  const ranked = playerScores.map((entry, idx) => {
    const prev = idx > 0 ? playerScores[idx - 1] : null;
    const isTiedWithPrev = prev ? Math.abs(entry._rawTotal - prev._rawTotal) <= 1e-6 : false;
    const { _rawTotal, ...clean } = entry;
    return {
      ...clean,
      rank: isTiedWithPrev ? null : idx + 1,
      isTied: false,
    };
  });
  for (let i = 0; i < ranked.length; i += 1) {
    if (ranked[i].rank === null) {
      ranked[i].rank = ranked[i - 1].rank;
      ranked[i].isTied = true;
      ranked[i - 1].isTied = true;
    }
  }

  const topThree = ranked.slice(0, 3);
  const hasUsableData = activeDeliveries.length > 0 && ranked.length > 0 && ranked[0].finalScore > 0;

  // Handle abandoned / insufficient data transparently
  if (matchStatus === 'ABANDONED' || (matchStatus === 'COMPLETED' && !hasUsableData)) {
    return {
      status: 'UNAVAILABLE',
      formulaVersion: MVP_FORMULA_VERSION,
      benchmarks,
      winningTeamId: winningTeamId ? String(winningTeamId) : null,
      selectionRuleApplied: null,
      tieBreakApplied: null,
      unavailableReason: matchStatus === 'ABANDONED'
        ? 'Match abandoned — no official Man of the Match award generated.'
        : 'Insufficient recorded match statistics to calculate Man of the Match.',
      systemGeneratedWinnerId: null,
      systemGeneratedWinner: null,
      playerScores: ranked,
      topThree,
    };
  }

  if (matchStatus !== 'COMPLETED') {
    return {
      status: 'PROVISIONAL',
      formulaVersion: MVP_FORMULA_VERSION,
      benchmarks,
      winningTeamId: winningTeamId ? String(winningTeamId) : null,
      selectionRuleApplied: null,
      tieBreakApplied: null,
      unavailableReason: null,
      systemGeneratedWinnerId: null,
      systemGeneratedWinner: null,
      playerScores: ranked,
      topThree,
    };
  }

  // Completed match automatic selection rule:
  // If winningTeamId is set and at least one winning-team player is in top 3,
  // select the highest-ranked winning-team player; otherwise select overall highest-ranked player.
  let winner = null;
  let selectionRuleApplied = 'OVERALL_HIGHEST';
  let tieBreakApplied = null;

  if (winningTeamId) {
    const winId = String(winningTeamId);
    const winningInTopThree = topThree.find((p) => String(p.teamId) === winId);
    if (winningInTopThree) {
      winner = winningInTopThree;
      selectionRuleApplied = winningInTopThree.playerId === topThree[0].playerId
        ? 'OVERALL_HIGHEST_AND_WINNING_TEAM'
        : 'WINNING_TEAM_PREFERENCE_TOP_THREE';
    } else {
      winner = topThree[0];
      selectionRuleApplied = 'OVERALL_HIGHEST_FALLBACK_NO_WINNER_IN_TOP_THREE';
    }
  } else {
    winner = topThree[0];
    selectionRuleApplied = 'TIED_MATCH_OVERALL_HIGHEST';
  }

  if (topThree.length > 1 && topThree[0].finalScore === topThree[1].finalScore) {
    tieBreakApplied = 'UNROUNDED_SCORE_THEN_WICKETS_THEN_RUNS_THEN_FIELDING';
  }

  return {
    status: 'FINAL',
    formulaVersion: MVP_FORMULA_VERSION,
    benchmarks,
    winningTeamId: winningTeamId ? String(winningTeamId) : null,
    selectionRuleApplied,
    tieBreakApplied,
    unavailableReason: null,
    systemGeneratedWinnerId: winner.playerId,
    systemGeneratedWinner: winner,
    playerScores: ranked,
    topThree,
  };
}
