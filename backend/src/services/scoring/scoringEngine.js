import { ballsToOversString, calculateEconomy, calculateRunRate, calculateStrikeRate } from '../../utils/overs.js';

export const BOWLER_CREDITED_DISMISSALS = new Set([
  'BOWLED',
  'CAUGHT',
  'LBW',
  'STUMPED',
  'HIT_WICKET',
]);

export const DISMISSAL_REQUIRES_FIELDER = new Set([
  'CAUGHT',
  'RUN_OUT',
  'STUMPED',
]);

export function isBowlerCreditedWicket(wicketType) {
  return BOWLER_CREDITED_DISMISSALS.has(wicketType);
}

/**
 * Computes delivery runs breakdown and legality deterministically.
 */
export function normalizeDeliveryEvent(input, rules = {}) {
  const widePenalty = Number(rules.wideRuns ?? 1);
  const noBallPenalty = Number(rules.noBallRuns ?? 1);

  const batterRuns = Math.max(0, Number(input.batterRuns || 0));
  const overthrowRuns = Math.max(0, Number(input.overthrowRuns || 0));
  const extrasInput = input.extras || {};

  const wide = Math.max(0, Number(extrasInput.wide || 0));
  const noBall = Math.max(0, Number(extrasInput.noBall || 0));
  const bye = Math.max(0, Number(extrasInput.bye || 0));
  const legBye = Math.max(0, Number(extrasInput.legBye || 0));
  const penalty = Math.max(0, Number(extrasInput.penalty || 0));

  // If caller flags wide/noBall boolean without explicit count, use configured default
  const effectiveWide = input.isWide ? Math.max(wide, widePenalty) : wide;
  const effectiveNoBall = input.isNoBall ? Math.max(noBall, noBallPenalty) : noBall;

  const isLegalDelivery = effectiveWide === 0 && effectiveNoBall === 0;
  // Batter cannot score batter runs on a wide
  const effectiveBatterRuns = effectiveWide > 0 ? 0 : batterRuns;

  const extrasTotal = effectiveWide + effectiveNoBall + bye + legBye + penalty;
  const totalRuns = effectiveBatterRuns + overthrowRuns + extrasTotal;

  // Boundary flags apply to batter runs off the bat (unless explicitly overridden)
  const isBoundaryFour = Boolean(input.isBoundaryFour ?? (effectiveWide === 0 && effectiveBatterRuns === 4 && bye === 0 && legBye === 0));
  const isBoundarySix = Boolean(input.isBoundarySix ?? (effectiveWide === 0 && effectiveBatterRuns === 6 && bye === 0 && legBye === 0));

  let wicket = null;
  if (input.wicket && input.wicket.type) {
    const type = input.wicket.type;
    // On a wide/no-ball, only certain dismissals are valid (e.g. RUN_OUT, STUMPED on wide, HIT_BALL_TWICE, OBSTRUCTING_FIELD)
    const bowlerCreditedWicket = isBowlerCreditedWicket(type) && (isLegalDelivery || (effectiveWide > 0 && type === 'STUMPED'));
    wicket = {
      type,
      dismissedPlayerId: String(input.wicket.dismissedPlayerId || input.strikerId),
      fielderId: input.wicket.fielderId ? String(input.wicket.fielderId) : null,
      assistingFielderId: input.wicket.assistingFielderId ? String(input.wicket.assistingFielderId) : null,
      isDirectHit: Boolean(input.wicket.isDirectHit && type === 'RUN_OUT' && !input.wicket.assistingFielderId),
      incomingBatterId: input.wicket.incomingBatterId ? String(input.wicket.incomingBatterId) : null,
      incomingBatterOnStrike:
        typeof input.wicket.incomingBatterOnStrike === 'boolean'
          ? input.wicket.incomingBatterOnStrike
          : null,
      bowlerCreditedWicket,
    };
  }

  return {
    batterRuns: effectiveBatterRuns,
    overthrowRuns,
    extras: {
      wide: effectiveWide,
      noBall: effectiveNoBall,
      bye,
      legBye,
      penalty,
    },
    extrasTotal,
    totalRuns,
    isLegalDelivery,
    isBoundaryFour,
    isBoundarySix,
    wicket,
  };
}

/**
 * Determines whether strike rotates after a delivery based on physical runs run.
 * Note: penalty runs and wide/no-ball base penalty do NOT rotate strike by themselves.
 */
export function shouldRotateStrike(normalized = {}) {
  const batterRuns = Number(normalized.batterRuns || 0);
  const overthrowRuns = Number(normalized.overthrowRuns || 0);
  const extras = normalized.extras || {};
  const wide = Number(extras.wide || 0);
  const noBall = Number(extras.noBall || 0);
  const bye = Number(extras.bye || 0);
  const legBye = Number(extras.legBye || 0);

  let runningRuns = 0;
  if (wide > 0) {
    // Wide base penalty is 1 (typically); any additional runs run rotate strike
    runningRuns = Math.max(0, wide - 1) + bye + legBye + overthrowRuns;
  } else if (noBall > 0) {
    runningRuns = batterRuns + bye + legBye + overthrowRuns;
  } else {
    runningRuns = batterRuns + bye + legBye + overthrowRuns;
  }

  return runningRuns % 2 === 1;
}

/**
 * Replays an ordered list of non-undone deliveries to produce the complete,
 * authoritative innings state and scorecard deterministically.
 */
export function replayInningsState({
  deliveries = [],
  oversLimit = 20,
  maxWickets = 10,
  targetRuns = null,
  initialStrikerId = null,
  initialNonStrikerId = null,
  initialBowlerId = null,
  playerMap = {},
}) {
  const activeDeliveries = deliveries
    .filter((d) => !d.isUndone)
    .sort((a, b) => a.sequenceNumber - b.sequenceNumber);

  let totalRuns = 0;
  let wickets = 0;
  let legalBalls = 0;
  const extras = { wide: 0, noBall: 0, bye: 0, legBye: 0, penalty: 0, total: 0 };

  let strikerId = initialStrikerId ? String(initialStrikerId) : null;
  let nonStrikerId = initialNonStrikerId ? String(initialNonStrikerId) : null;
  let bowlerId = initialBowlerId ? String(initialBowlerId) : null;

  const batters = new Map();
  const bowlers = new Map();
  const fallOfWickets = [];
  const partnerships = [];
  const battingOrder = [];
  const bowlingOrder = [];

  // Track runs conceded per over per bowler for maiden calculation
  let currentOverBowlerId = null;
  let currentOverLegalBalls = 0;
  let currentOverBowlerRuns = 0;
  let currentOverNumber = 0;

  let currentPartnership = null;

  function ensureBatter(id) {
    const key = String(id);
    if (!batters.has(key)) {
      batters.set(key, {
        playerId: key,
        name: playerMap[key]?.fullName || 'Unknown Batter',
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        strikeRate: 0,
        isOut: false,
        isRetiredHurt: false,
        dismissal: null,
        dismissalText: 'not out',
      });
      battingOrder.push(key);
    }
    return batters.get(key);
  }

  function ensureBowler(id) {
    const key = String(id);
    if (!bowlers.has(key)) {
      bowlers.set(key, {
        playerId: key,
        name: playerMap[key]?.fullName || 'Unknown Bowler',
        legalBalls: 0,
        overs: '0.0',
        maidens: 0,
        runsConceded: 0,
        wickets: 0,
        dots: 0,
        wides: 0,
        noBalls: 0,
        economy: 0,
      });
      bowlingOrder.push(key);
    }
    return bowlers.get(key);
  }

  function formatDismissal(wicket) {
    if (!wicket) return 'not out';
    const fielderName = wicket.fielderId ? (playerMap[String(wicket.fielderId)]?.fullName || 'Fielder') : '';
    const bowlerName = bowlerId ? (playerMap[String(bowlerId)]?.fullName || 'Bowler') : '';
    switch (wicket.type) {
      case 'BOWLED':
        return `b ${bowlerName}`;
      case 'LBW':
        return `lbw b ${bowlerName}`;
      case 'CAUGHT':
        return fielderName ? `c ${fielderName} b ${bowlerName}` : `c & b ${bowlerName}`;
      case 'STUMPED':
        return `st ${fielderName || 'wk'} b ${bowlerName}`;
      case 'RUN_OUT':
        return fielderName ? `run out (${fielderName})` : 'run out';
      case 'HIT_WICKET':
        return `hit wicket b ${bowlerName}`;
      case 'RETIRED_OUT':
        return 'retired out';
      default:
        return wicket.type.toLowerCase().replace(/_/g, ' ');
    }
  }

  if (strikerId) ensureBatter(strikerId);
  if (nonStrikerId) ensureBatter(nonStrikerId);
  if (bowlerId) ensureBowler(bowlerId);

  const recentDeliveries = [];

  for (const d of activeDeliveries) {
    const dStriker = String(d.strikerId);
    const dNonStriker = String(d.nonStrikerId);
    const dBowler = String(d.bowlerId);
    strikerId = dStriker;
    nonStrikerId = dNonStriker;
    bowlerId = dBowler;

    // Handle Retired Hurt event (no ball, no runs, no wicket; batter may return later)
    if (d.retiredHurt && d.retiredHurt.batterPlayerId) {
      const retiringId = String(d.retiredHurt.batterPlayerId);
      const retiringBat = ensureBatter(retiringId);
      retiringBat.isRetiredHurt = true;
      retiringBat.dismissalText = 'retired hurt';

      if (currentPartnership) {
        currentPartnership.isCurrent = false;
        partnerships.push(currentPartnership);
        currentPartnership = null;
      }

      if (d.retiredHurt.incomingBatterId) {
        const incomingId = String(d.retiredHurt.incomingBatterId);
        const incomingBat = ensureBatter(incomingId);
        if (incomingBat.isRetiredHurt) {
          incomingBat.isRetiredHurt = false;
          incomingBat.dismissalText = 'not out';
        }
        if (retiringId === strikerId) strikerId = incomingId;
        else if (retiringId === nonStrikerId) nonStrikerId = incomingId;
      }

      recentDeliveries.push({
        deliveryId: d._id ? String(d._id) : null,
        sequenceNumber: d.sequenceNumber,
        overLabel: `${d.overNumber}.${d.ballInOver}`,
        badgeLabel: 'RH',
        totalRuns: 0,
        isWicket: false,
        isFour: false,
        isSix: false,
        isExtra: false,
        isLegalDelivery: false,
        isRetiredHurt: true,
      });
      continue;
    }

    const bat = ensureBatter(dStriker);
    ensureBatter(dNonStriker);
    const bowl = ensureBowler(dBowler);

    if (!currentPartnership) {
      currentPartnership = {
        batterAId: dStriker,
        batterBId: dNonStriker,
        batterAName: playerMap[dStriker]?.fullName || 'Batter',
        batterBName: playerMap[dNonStriker]?.fullName || 'Batter',
        runs: 0,
        balls: 0,
        isCurrent: true,
      };
    }

    const ex = d.extras || {};
    const exWide = Number(ex.wide || 0);
    const exNoBall = Number(ex.noBall || 0);
    const exBye = Number(ex.bye || 0);
    const exLegBye = Number(ex.legBye || 0);
    const exPenalty = Number(ex.penalty || 0);
    const batRuns = Number(d.batterRuns || 0);
    const overthrows = Number(d.overthrowRuns || 0);
    const delTotal = Number(d.totalRuns ?? batRuns + overthrows + exWide + exNoBall + exBye + exLegBye + exPenalty);

    // Team totals
    totalRuns += delTotal;
    extras.wide += exWide;
    extras.noBall += exNoBall;
    extras.bye += exBye;
    extras.legBye += exLegBye;
    extras.penalty += exPenalty;
    extras.total += exWide + exNoBall + exBye + exLegBye + exPenalty;

    // Batter stats: batter faces ball unless it's a wide
    if (exWide === 0) {
      bat.balls += 1;
      bat.runs += batRuns + (exBye === 0 && exLegBye === 0 ? overthrows : 0);
      if (d.isBoundaryFour) bat.fours += 1;
      if (d.isBoundarySix) bat.sixes += 1;
    }

    // Bowler stats: wides, no-balls, batter runs, overthrows (not byes/leg-byes/penalties)
    const bowlerRunsThisBall = batRuns + (exBye === 0 && exLegBye === 0 ? overthrows : 0) + exWide + exNoBall;
    bowl.runsConceded += bowlerRunsThisBall;
    if (exWide > 0) bowl.wides += exWide;
    if (exNoBall > 0) bowl.noBalls += exNoBall;

    // Track over-level runs for maidens
    if (currentOverBowlerId !== dBowler || currentOverLegalBalls === 0) {
      currentOverBowlerId = dBowler;
    }
    currentOverBowlerRuns += bowlerRunsThisBall;

    if (d.isLegalDelivery) {
      legalBalls += 1;
      bowl.legalBalls += 1;
      currentOverLegalBalls += 1;
      currentPartnership.balls += 1;
      if (bowlerRunsThisBall === 0) {
        bowl.dots += 1;
      }
    }

    currentPartnership.runs += delTotal;

    const overCompleted = d.isLegalDelivery && currentOverLegalBalls === 6;
    if (overCompleted) {
      if (currentOverBowlerRuns === 0) {
        bowl.maidens += 1;
      }
      currentOverLegalBalls = 0;
      currentOverBowlerRuns = 0;
      currentOverNumber += 1;
    }

    // Wicket handling
    let wicketFallen = false;
    let explicitIncomingId = null;
    let explicitIncomingOnStrike = null;
    if (d.wicket && d.wicket.type) {
      wicketFallen = true;
      wickets += 1;
      const dismissedId = String(d.wicket.dismissedPlayerId || dStriker);
      const dismissedBat = ensureBatter(dismissedId);
      dismissedBat.isOut = true;
      dismissedBat.dismissal = {
        type: d.wicket.type,
        bowlerId: dBowler,
        fielderId: d.wicket.fielderId ? String(d.wicket.fielderId) : null,
        assistingFielderId: d.wicket.assistingFielderId ? String(d.wicket.assistingFielderId) : null,
        isDirectHit: Boolean(d.wicket.isDirectHit),
        bowlerCreditedWicket: Boolean(d.wicket.bowlerCreditedWicket),
      };
      dismissedBat.dismissalText = formatDismissal(d.wicket);

      if (d.wicket.bowlerCreditedWicket) {
        bowl.wickets += 1;
      }

      fallOfWickets.push({
        wicketNumber: wickets,
        runs: totalRuns,
        overs: ballsToOversString(legalBalls),
        playerId: dismissedId,
        playerName: dismissedBat.name,
        dismissalText: dismissedBat.dismissalText,
      });

      currentPartnership.isCurrent = false;
      partnerships.push(currentPartnership);
      currentPartnership = null;

      // Bring in incoming batter (allows a previously retired-hurt batter to return)
      if (d.wicket.incomingBatterId) {
        const incomingId = String(d.wicket.incomingBatterId);
        const incomingBat = ensureBatter(incomingId);
        if (incomingBat.isRetiredHurt) {
          incomingBat.isRetiredHurt = false;
          incomingBat.dismissalText = 'not out';
        }
        explicitIncomingId = incomingId;
        if (typeof d.wicket.incomingBatterOnStrike === 'boolean') {
          explicitIncomingOnStrike = d.wicket.incomingBatterOnStrike;
        } else if (d.wicket.type === 'CAUGHT') {
          // MCC Law 18.11: new batter always takes strike on a catch (before end-of-over swap)
          explicitIncomingOnStrike = true;
        }

        if (dismissedId === strikerId) {
          strikerId = incomingId;
        } else {
          nonStrikerId = incomingId;
        }
      }
    }

    // Build delivery badge label for strip
    let badgeLabel = String(delTotal);
    if (wicketFallen) {
      if (exWide > 0) badgeLabel = exWide > 1 ? `${exWide}Wd+W` : 'Wd+W';
      else if (exNoBall > 0) badgeLabel = batRuns > 0 ? `Nb+${batRuns}+W` : 'Nb+W';
      else if (exBye > 0) badgeLabel = `${exBye}B+W`;
      else if (exLegBye > 0) badgeLabel = `${exLegBye}Lb+W`;
      else if (batRuns > 0) badgeLabel = `${batRuns}+W`;
      else badgeLabel = 'W';
    } else if (exWide > 0) badgeLabel = exWide > 1 ? `${exWide}Wd` : 'Wd';
    else if (exNoBall > 0) badgeLabel = batRuns > 0 ? `Nb+${batRuns}` : 'Nb';
    else if (exBye > 0) badgeLabel = `${exBye}B`;
    else if (exLegBye > 0) badgeLabel = `${exLegBye}Lb`;
    else if (delTotal === 0) badgeLabel = '0';

    recentDeliveries.push({
      deliveryId: d._id ? String(d._id) : null,
      sequenceNumber: d.sequenceNumber,
      overLabel: `${d.overNumber}.${d.ballInOver}`,
      badgeLabel,
      totalRuns: delTotal,
      isWicket: wicketFallen,
      isFour: Boolean(d.isBoundaryFour),
      isSix: Boolean(d.isBoundarySix),
      isExtra: exWide > 0 || exNoBall > 0 || exBye > 0 || exLegBye > 0 || exPenalty > 0,
      isLegalDelivery: Boolean(d.isLegalDelivery),
    });

    // Strike rotation from physical runs completed (bat, bye, leg-bye, overthrow, extra wide runs)
    if (shouldRotateStrike({ batterRuns: batRuns, overthrowRuns: overthrows, extras: ex })) {
      const tmp = strikerId;
      strikerId = nonStrikerId;
      nonStrikerId = tmp;
    }

    // Apply explicit incoming batter end (for run-outs where batters crossed or caught under Law 18.11)
    if (explicitIncomingId && explicitIncomingOnStrike !== null) {
      const otherId = strikerId === explicitIncomingId ? nonStrikerId : strikerId;
      if (explicitIncomingOnStrike) {
        strikerId = explicitIncomingId;
        nonStrikerId = otherId;
      } else {
        strikerId = otherId;
        nonStrikerId = explicitIncomingId;
      }
    }

    // End of over strike swap
    if (overCompleted) {
      const tmp = strikerId;
      strikerId = nonStrikerId;
      nonStrikerId = tmp;
    }
  }

  // Finalize derived batter & bowler rates.
  // Cricket invariant: at most 2 batters (striker & non-striker) can be "not out" at the same time.
  // Any other non-out batter who left the crease is marked "retired hurt".
  const activeCrease = new Set([strikerId, nonStrikerId].filter(Boolean).map(String));
  const battingList = battingOrder.map((id) => {
    const b = batters.get(id);
    const isAtCrease = activeCrease.has(String(b.playerId));
    let isRetiredHurt = Boolean(b.isRetiredHurt && !b.isOut);
    let dismissalText = b.dismissalText;
    if (!b.isOut && !isAtCrease) {
      isRetiredHurt = true;
      dismissalText = 'retired hurt';
    } else if (!b.isOut && isAtCrease) {
      isRetiredHurt = false;
      dismissalText = 'not out';
    }
    return {
      ...b,
      isRetiredHurt,
      dismissalText,
      strikeRate: calculateStrikeRate(b.runs, b.balls),
    };
  });

  const bowlingList = bowlingOrder.map((id) => {
    const bw = bowlers.get(id);
    return {
      ...bw,
      overs: ballsToOversString(bw.legalBalls),
      economy: calculateEconomy(bw.runsConceded, bw.legalBalls),
    };
  });

  if (currentPartnership) {
    partnerships.push(currentPartnership);
  }

  // Determine innings completion
  const totalBallsLimit = oversLimit * 6;
  let isCompleted = false;
  let completionReason = null;

  if (targetRuns !== null && totalRuns >= targetRuns) {
    isCompleted = true;
    completionReason = 'TARGET_REACHED';
  } else if (wickets >= maxWickets) {
    isCompleted = true;
    completionReason = 'ALL_OUT';
  } else if (legalBalls >= totalBallsLimit) {
    isCompleted = true;
    completionReason = 'OVERS_COMPLETED';
  }

  const runsNeeded = targetRuns !== null ? Math.max(0, targetRuns - totalRuns) : null;
  const ballsRemaining = Math.max(0, totalBallsLimit - legalBalls);

  return {
    totalRuns,
    wickets,
    legalBalls,
    overs: ballsToOversString(legalBalls),
    currentRunRate: calculateRunRate(totalRuns, legalBalls),
    requiredRunRate: targetRuns !== null && ballsRemaining > 0 && runsNeeded > 0
      ? calculateRunRate(runsNeeded, ballsRemaining)
      : targetRuns !== null && runsNeeded === 0 ? 0 : null,
    runsNeeded,
    ballsRemaining,
    extras,
    strikerId,
    nonStrikerId,
    bowlerId,
    currentOverNumber,
    currentOverLegalBalls,
    overJustCompleted: activeDeliveries.length > 0 && activeDeliveries[activeDeliveries.length - 1].isLegalDelivery && currentOverLegalBalls === 0,
    lastSequenceNumber: activeDeliveries.length > 0 ? activeDeliveries[activeDeliveries.length - 1].sequenceNumber : 0,
    isCompleted,
    completionReason,
    scorecard: {
      batting: battingList,
      bowling: bowlingList,
      fallOfWickets,
      partnerships,
      recentDeliveries: recentDeliveries.slice(-18),
    },
  };
}

/**
 * Determines match result once innings 2 is completed.
 */
export function computeMatchResult({ innings1, innings2, teamAId, teamBId, teamNames = {} }) {
  if (!innings1 || !innings2) return null;
  const firstBattingId = String(innings1.battingTeamId);
  const secondBattingId = String(innings2.battingTeamId);
  const firstName = teamNames[firstBattingId] || 'Team 1';
  const secondName = teamNames[secondBattingId] || 'Team 2';

  if (innings2.totalRuns > innings1.totalRuns) {
    const wicketsLeft = Math.max(0, (innings2.maxWickets ?? 10) - innings2.wickets);
    return {
      type: 'WIN_BY_WICKETS',
      winnerTeamId: secondBattingId,
      margin: wicketsLeft,
      summary: `${secondName} won by ${wicketsLeft} wicket${wicketsLeft === 1 ? '' : 's'}`,
    };
  }
  if (innings1.totalRuns > innings2.totalRuns) {
    const runMargin = innings1.totalRuns - innings2.totalRuns;
    return {
      type: 'WIN_BY_RUNS',
      winnerTeamId: firstBattingId,
      margin: runMargin,
      summary: `${firstName} won by ${runMargin} run${runMargin === 1 ? '' : 's'}`,
    };
  }
  return {
    type: 'TIE',
    winnerTeamId: null,
    margin: 0,
    summary: 'Match tied',
  };
}
