import { Match, Innings, Delivery, Commentary, PlayerProfile, Team, TeamPlayer } from '../../models/index.js';
import { normalizeDeliveryEvent, replayInningsState, computeMatchResult } from './scoringEngine.js';
import { generateDeliveryCommentary } from './commentaryGenerator.js';
import { recalculateAndPersistMatchMvp } from '../statistics/mvpPersistenceService.js';
import { recordActivity } from '../auditService.js';
import { ballsToOversString } from '../../utils/overs.js';
import { BadRequestError, NotFoundError } from '../../utils/errors.js';

// Short-TTL per-match player name map cache (saves PlayerProfile + TeamPlayer Atlas queries on every ball)
const PLAYER_MAP_TTL_MS = 5 * 60 * 1000;
const matchPlayerMapCache = new Map();

export function invalidateMatchPlayerCache(matchId) {
  if (matchId) matchPlayerMapCache.delete(String(matchId));
}

async function loadPlayerMap(match, deliveries = [], extraIds = []) {
  const xiA = match.playingXiTeamA || [];
  const xiB = match.playingXiTeamB || [];
  const idSet = new Set([
    ...xiA.map((p) => String(p.playerId)),
    ...xiB.map((p) => String(p.playerId)),
    ...extraIds.filter(Boolean).map(String),
  ]);
  for (const d of deliveries) {
    if (d.strikerId) idSet.add(String(d.strikerId));
    if (d.nonStrikerId) idSet.add(String(d.nonStrikerId));
    if (d.bowlerId) idSet.add(String(d.bowlerId));
    if (d.wicket?.dismissedPlayerId) idSet.add(String(d.wicket.dismissedPlayerId));
    if (d.wicket?.fielderId) idSet.add(String(d.wicket.fielderId));
    if (d.retiredHurt?.batterPlayerId) idSet.add(String(d.retiredHurt.batterPlayerId));
    if (d.retiredHurt?.incomingBatterId) idSet.add(String(d.retiredHurt.incomingBatterId));
  }

  const cacheKey = String(match._id);
  const cachedEntry =
    process.env.NODE_ENV !== 'test' ? matchPlayerMapCache.get(cacheKey) : null;
  if (cachedEntry && cachedEntry.expiresAt > Date.now()) {
    const allPresent = [...idSet].every((id) => cachedEntry.map[id]);
    if (allPresent && (xiA.length > 0 && xiB.length > 0 || cachedEntry.loadedSquad)) {
      return cachedEntry.map;
    }
  }

  let loadedSquad = false;
  // Only query TeamPlayer fallback when Playing XI isn't fully set (saves a DB round-trip per ball!)
  if (xiA.length === 0 || xiB.length === 0) {
    const teamIds = [match.teamAId?._id || match.teamAId, match.teamBId?._id || match.teamBId].filter(Boolean);
    if (teamIds.length > 0) {
      const squadRows = await TeamPlayer.find({
        tournamentId: match.tournamentId ? (match.tournamentId?._id || match.tournamentId) : null,
        teamId: { $in: teamIds },
        isActive: true,
      })
        .select('playerId')
        .lean();
      for (const r of squadRows) idSet.add(String(r.playerId));
      loadedSquad = true;
    }
  }

  if (idSet.size === 0) return {};
  const profiles = await PlayerProfile.find({ _id: { $in: [...idSet] } }).select('fullName photoUrl').lean();
  const map = {};
  for (const p of profiles) map[String(p._id)] = p;
  if (process.env.NODE_ENV !== 'test') {
    if (matchPlayerMapCache.size > 200) matchPlayerMapCache.clear();
    matchPlayerMapCache.set(cacheKey, { map, loadedSquad, expiresAt: Date.now() + PLAYER_MAP_TTL_MS });
  }
  return map;
}

function getAllowedXiSets(match, innings) {
  const xiA = new Set((match.playingXiTeamA || []).map((p) => String(p.playerId)));
  const xiB = new Set((match.playingXiTeamB || []).map((p) => String(p.playerId)));
  const isTeamABatting = String(innings.battingTeamId) === String(match.teamAId);
  return {
    battingXi: isTeamABatting ? xiA : xiB,
    bowlingXi: isTeamABatting ? xiB : xiA,
  };
}

export async function syncInningsAndMatchSnapshot({
  match,
  innings,
  io = null,
  actorUserId = null,
  preloadedDeliveries = null,
  preloadedPlayerMap = null,
}) {
  const deliveries =
    preloadedDeliveries ||
    (await Delivery.find({ inningsId: innings._id, isUndone: false })
      .sort({ sequenceNumber: 1 })
      .lean());
  const playerMap =
    preloadedPlayerMap ||
    (await loadPlayerMap(match, deliveries, [
      innings.strikerId,
      innings.nonStrikerId,
      innings.bowlerId,
    ]));

  const state = replayInningsState({
    deliveries,
    oversLimit: innings.oversLimit,
    maxWickets: innings.maxWickets,
    targetRuns: innings.targetRuns,
    initialStrikerId: innings.strikerId,
    initialNonStrikerId: innings.nonStrikerId,
    initialBowlerId: innings.bowlerId,
    playerMap,
  });

  innings.totalRuns = state.totalRuns;
  innings.wickets = state.wickets;
  innings.legalBalls = state.legalBalls;
  innings.extras = state.extras;
  innings.strikerId = state.strikerId || innings.strikerId;
  innings.nonStrikerId = state.nonStrikerId || innings.nonStrikerId;
  innings.bowlerId = state.bowlerId || innings.bowlerId;
  innings.lastSequenceNumber = state.lastSequenceNumber;
  innings.scorecard = state.scorecard;

  const justCompletedInnings = innings.status !== 'COMPLETED' && state.isCompleted;
  if (state.isCompleted && innings.status !== 'COMPLETED') {
    innings.status = 'COMPLETED';
    innings.completionReason = state.completionReason;
    innings.completedAt = new Date();
  }

  // Update match lightweight summary
  const isTeamABatting = String(innings.battingTeamId) === String(match.teamAId);
  const scoreObj = {
    runs: state.totalRuns,
    wickets: state.wickets,
    balls: state.legalBalls,
    overs: state.overs,
  };
  if (isTeamABatting) match.summary.teamAScore = scoreObj;
  else match.summary.teamBScore = scoreObj;

  match.summary.battingTeamId = innings.battingTeamId;
  match.summary.bowlingTeamId = innings.bowlingTeamId;
  match.summary.currentRunRate = state.currentRunRate;
  match.summary.requiredRunRate = state.requiredRunRate;
  match.summary.runsNeeded = state.runsNeeded;
  match.summary.ballsRemaining = state.ballsRemaining;

  let matchJustCompleted = false;
  if (justCompletedInnings) {
    if (innings.inningsNumber === 1) {
      match.targetRuns = state.totalRuns + 1;
      match.status = 'INNINGS_BREAK';
    } else if (innings.inningsNumber === 2) {
      const [inn1, teams] = await Promise.all([
        Innings.findOne({ matchId: match._id, inningsNumber: 1 }).lean(),
        Team.find({ _id: { $in: [match.teamAId, match.teamBId] } }).select('name').lean(),
      ]);
      const teamNames = {};
      for (const t of teams) teamNames[String(t._id)] = t.name;

      match.result = computeMatchResult({
        innings1: inn1,
        innings2: innings,
        teamAId: match.teamAId,
        teamBId: match.teamBId,
        teamNames,
      });
      match.status = 'COMPLETED';
      match.completedAt = new Date();
      matchJustCompleted = true;
    }
  }

  // Persist innings and match in parallel (ONLY essential live score + scorecard state!)
  await Promise.all([innings.save(), match.save()]);

  // Broadcast live score + individual player stats + full scorecard IMMEDIATELY
  if (io) {
    io.to(`match:${match._id}`).emit('score:updated', {
      matchId: String(match._id),
      status: match.status,
      targetRuns: match.targetRuns ?? null,
      currentInningsNumber: innings.inningsNumber,
      inningsNumber: innings.inningsNumber,
      summary: match.summary,
      inningsPatch: {
        _id: String(innings._id),
        inningsNumber: innings.inningsNumber,
        battingTeamId: String(innings.battingTeamId),
        bowlingTeamId: String(innings.bowlingTeamId),
        oversLimit: innings.oversLimit,
        maxWickets: innings.maxWickets,
        targetRuns: innings.targetRuns ?? null,
        status: innings.status,
        completionReason: innings.completionReason ?? null,
        totalRuns: state.totalRuns,
        wickets: state.wickets,
        legalBalls: state.legalBalls,
        extras: state.extras,
        strikerId: state.strikerId,
        nonStrikerId: state.nonStrikerId,
        bowlerId: state.bowlerId,
        lastSequenceNumber: state.lastSequenceNumber,
        scorecard: state.scorecard,
      },
      scorecard: state.scorecard,
      currentState: {
        strikerId: state.strikerId,
        nonStrikerId: state.nonStrikerId,
        bowlerId: state.bowlerId,
        overJustCompleted: state.overJustCompleted,
        lastSequenceNumber: state.lastSequenceNumber,
      },
      result: match.result,
    });
    if (justCompletedInnings) {
      io.to(`match:${match._id}`).emit('innings:completed', {
        matchId: String(match._id),
        inningsNumber: innings.inningsNumber,
        completionReason: innings.completionReason,
        targetRuns: match.targetRuns,
      });
    }
    if (matchJustCompleted) {
      io.to(`match:${match._id}`).emit('match:completed', {
        matchId: String(match._id),
        result: match.result,
      });
      if (match.tournamentId) {
        io.to(`tournament:${match.tournamentId}`).emit('leaderboard:updated', {
          tournamentId: String(match.tournamentId),
          matchId: String(match._id),
        });
      }
    }
  }

  // Only calculate MVP & Man of the Match when the match is FINISHED (COMPLETED / ABANDONED).
  // Zero MVP work happens during live ball-by-ball scoring!
  let mvpRes = null;
  if (match.status === 'COMPLETED' || match.status === 'ABANDONED') {
    const mvpPreloaded =
      innings.inningsNumber === 1
        ? { match, innings: [innings.toObject()], deliveries, playerMap }
        : { match, playerMap };
    mvpRes = await recalculateAndPersistMatchMvp(match._id, {
      io,
      actorUserId,
      preloaded: mvpPreloaded,
    });
  }

  return { state, innings, match, mvp: mvpRes };
}

export async function recordDeliveryEvent({ matchId, input, actorUserId, io = null }) {
  // Batch ALL independent initial reads into a single parallel round-trip
  const [match, existing, initialInnings, activeDeliveries, lastDelivery] = await Promise.all([
    Match.findById(matchId),
    Delivery.findOne({ matchId, clientEventId: input.clientEventId }).lean(),
    input.inningsId
      ? Innings.findOne({ _id: input.inningsId, matchId })
      : Promise.resolve(null),
    input.inningsId
      ? Delivery.find({ inningsId: input.inningsId, isUndone: false }).sort({ sequenceNumber: 1 }).lean()
      : Promise.resolve(null),
    input.inningsId
      ? Delivery.findOne({ inningsId: input.inningsId }).sort({ sequenceNumber: -1 }).select('sequenceNumber').lean()
      : Promise.resolve(null),
  ]);

  if (!match) throw new NotFoundError('Match not found');
  if (match.status === 'COMPLETED' || match.status === 'ABANDONED') {
    throw new BadRequestError('Cannot record deliveries on a closed or abandoned match.');
  }

  // Idempotency check: reject/return existing delivery for duplicate clientEventId
  if (existing) {
    const existingInnings = initialInnings && String(initialInnings._id) === String(existing.inningsId)
      ? initialInnings.toObject()
      : await Innings.findById(existing.inningsId).lean();
    return { duplicate: true, delivery: existing, innings: existingInnings };
  }

  const innings =
    initialInnings ||
    (await Innings.findOne({ matchId, inningsNumber: match.currentInningsNumber || 1 }));

  if (!innings) throw new NotFoundError('Active innings not found. Start an innings before scoring.');
  if (innings.status === 'COMPLETED') {
    throw new BadRequestError('This innings is already completed.');
  }

  const strikerId = input.strikerId || innings.strikerId;
  const nonStrikerId = input.nonStrikerId || innings.nonStrikerId;
  const bowlerId = input.bowlerId || innings.bowlerId;

  if (!strikerId || !nonStrikerId || !bowlerId) {
    throw new BadRequestError('Striker, non-striker, and bowler are required.');
  }
  if (String(strikerId) === String(nonStrikerId)) {
    throw new BadRequestError('Striker and non-striker must be different players.');
  }

  // Enforce crease-lock & out/retired-hurt batter eligibility rules
  const currentCrease = new Set(
    [innings.strikerId, innings.nonStrikerId].filter(Boolean).map((id) => String(id))
  );
  const battingRecords = innings.scorecard?.batting || [];
  const outPlayerIds = new Set(battingRecords.filter((b) => b.isOut).map((b) => String(b.playerId)));

  if (currentCrease.size === 2) {
    if (!currentCrease.has(String(strikerId)) || !currentCrease.has(String(nonStrikerId))) {
      throw new BadRequestError(
        'Cannot change striker or non-striker during an innings. A batter can only be replaced after getting OUT or RETIRED HURT.'
      );
    }
  }

  // Validate against playing XI when configured
  const { battingXi, bowlingXi } = getAllowedXiSets(match, innings);
  if (battingXi.size > 0 && (!battingXi.has(String(strikerId)) || !battingXi.has(String(nonStrikerId)))) {
    throw new BadRequestError('Striker and non-striker must belong to the batting Playing XI.');
  }
  if (bowlingXi.size > 0 && !bowlingXi.has(String(bowlerId))) {
    throw new BadRequestError('Bowler must belong to the bowling Playing XI.');
  }

  // Check incoming batter eligibility for WICKET or RETIRED HURT
  if (input.retiredHurt?.batterPlayerId) {
    const retiringId = String(input.retiredHurt.batterPlayerId);
    const incomingId = String(input.retiredHurt.incomingBatterId);
    if (!currentCrease.has(retiringId)) {
      throw new BadRequestError('Only a batter currently at the crease can retire hurt.');
    }
    if (outPlayerIds.has(incomingId)) {
      throw new BadRequestError('An OUT batter cannot come back to bat.');
    }
    if (currentCrease.has(incomingId)) {
      throw new BadRequestError('Incoming batter is already at the crease.');
    }
    if (battingXi.size > 0 && !battingXi.has(incomingId)) {
      throw new BadRequestError('Incoming batter must belong to the batting Playing XI.');
    }
  } else if (input.wicket?.incomingBatterId) {
    const incomingId = String(input.wicket.incomingBatterId);
    if (outPlayerIds.has(incomingId)) {
      throw new BadRequestError('An OUT batter cannot come back to bat.');
    }
    if (currentCrease.has(incomingId)) {
      throw new BadRequestError('Incoming batter is already at the crease.');
    }
    if (battingXi.size > 0 && !battingXi.has(incomingId)) {
      throw new BadRequestError('Incoming batter must belong to the batting Playing XI.');
    }
  }

  const isRetiredHurtEvent = Boolean(input.retiredHurt?.batterPlayerId);
  const normalized = isRetiredHurtEvent
    ? {
        batterRuns: 0,
        overthrowRuns: 0,
        extras: { wide: 0, noBall: 0, bye: 0, legBye: 0, penalty: 0 },
        totalRuns: 0,
        isLegalDelivery: false,
        isBoundaryFour: false,
        isBoundarySix: false,
        wicket: null,
      }
    : normalizeDeliveryEvent({ ...input, strikerId, nonStrikerId, bowlerId }, match.rules);

  // If inningsId wasn't passed in the request, fetch deliveries/lastDelivery now
  const [resolvedDeliveries, resolvedLast] = activeDeliveries
    ? [activeDeliveries, lastDelivery]
    : await Promise.all([
        Delivery.find({ inningsId: innings._id, isUndone: false }).sort({ sequenceNumber: 1 }).lean(),
        Delivery.findOne({ inningsId: innings._id }).sort({ sequenceNumber: -1 }).select('sequenceNumber').lean(),
      ]);

  const nextSeq = Math.max(innings.lastSequenceNumber || 0, resolvedLast?.sequenceNumber || 0) + 1;
  const overNumber = Math.floor((innings.legalBalls || 0) / 6);
  const ballInOver = ((innings.legalBalls || 0) % 6) + 1;
  const overLabel = `${overNumber}.${ballInOver}`;

  // Create delivery AND load player names once in parallel!
  const [delivery, playerMap] = await Promise.all([
    Delivery.create({
      matchId: match._id,
      inningsId: innings._id,
      sequenceNumber: nextSeq,
      overNumber,
      ballInOver,
      strikerId,
      nonStrikerId,
      bowlerId,
      batterRuns: normalized.batterRuns,
      overthrowRuns: normalized.overthrowRuns,
      extras: normalized.extras,
      totalRuns: normalized.totalRuns,
      isLegalDelivery: normalized.isLegalDelivery,
      isBoundaryFour: normalized.isBoundaryFour,
      isBoundarySix: normalized.isBoundarySix,
      wicket: normalized.wicket,
      retiredHurt: isRetiredHurtEvent
        ? {
            batterPlayerId: input.retiredHurt.batterPlayerId,
            incomingBatterId: input.retiredHurt.incomingBatterId,
            reason: input.retiredHurt.reason || null,
          }
        : undefined,
      runSaved: input.runSaved || undefined,
      contextBefore: {
        runs: innings.totalRuns || 0,
        wickets: innings.wickets || 0,
        legalBalls: innings.legalBalls || 0,
        targetRuns: innings.targetRuns ?? null,
        oversLimit: innings.oversLimit,
      },
      clientEventId: input.clientEventId,
      createdByUserId: actorUserId,
    }),
    loadPlayerMap(match, resolvedDeliveries, [
      strikerId,
      nonStrikerId,
      bowlerId,
      normalized.wicket?.dismissedPlayerId,
      normalized.wicket?.fielderId,
      input.retiredHurt?.batterPlayerId,
      input.retiredHurt?.incomingBatterId,
    ]),
  ]);

  if (match.status !== 'LIVE') {
    match.status = 'LIVE';
  }

  const commData = isRetiredHurtEvent
    ? {
        overLabel,
        text: `${playerMap[String(input.retiredHurt.batterPlayerId)]?.fullName || 'Batter'} retired hurt. ${playerMap[String(input.retiredHurt.incomingBatterId)]?.fullName || 'Incoming batter'} comes to the crease.`,
        tag: 'INNINGS',
      }
    : generateDeliveryCommentary({
        normalized,
        overLabel,
        strikerName: playerMap[String(strikerId)]?.fullName,
        bowlerName: playerMap[String(bowlerId)]?.fullName,
        fielderName: normalized.wicket?.fielderId ? playerMap[String(normalized.wicket.fielderId)]?.fullName : null,
      });

  const allInningsDeliveries = [...resolvedDeliveries, delivery.toObject()];

  // Fast critical path: ONLY update & persist live score + player stats + full scorecard!
  const synced = await syncInningsAndMatchSnapshot({
    match,
    innings,
    io,
    actorUserId,
    preloadedDeliveries: allInningsDeliveries,
    preloadedPlayerMap: playerMap,
  });

  // Emit ball/wicket/over events right away
  if (io) {
    io.to(`match:${match._id}`).emit('ball:recorded', {
      matchId: String(match._id),
      inningsId: String(innings._id),
      sequenceNumber: delivery.sequenceNumber,
      delivery,
    });
    if (normalized.wicket) {
      io.to(`match:${match._id}`).emit('wicket:fallen', {
        matchId: String(match._id),
        overLabel,
        wicket: normalized.wicket,
        score: `${synced.state.totalRuns}/${synced.state.wickets}`,
      });
    }
    if (synced.state.overJustCompleted) {
      io.to(`match:${match._id}`).emit('over:completed', {
        matchId: String(match._id),
        completedOvers: Math.floor(synced.state.legalBalls / 6),
        score: `${synced.state.totalRuns}/${synced.state.wickets}`,
      });
    }
  }

  // Non-blocking background persistence for commentary & activity audit log
  // (keeps live umpire scoring fast as hell without blocking the HTTP response)
  Commentary.create({
    matchId: match._id,
    inningsId: innings._id,
    deliveryId: delivery._id,
    ...commData,
    isAuto: true,
    createdByUserId: actorUserId,
  })
    .then((createdCommentary) => {
      if (io) io.to(`match:${match._id}`).emit('commentary:added', createdCommentary);
    })
    .catch(() => {});

  recordActivity({
    actorUserId,
    tournamentId: match.tournamentId,
    matchId: match._id,
    entityType: 'Delivery',
    entityId: delivery._id,
    action: 'DELIVERY_RECORDED',
    summary: `Recorded ${overLabel} (${normalized.totalRuns} run${normalized.totalRuns === 1 ? '' : 's'}${normalized.wicket ? ', WICKET' : ''})`,
    after: { sequenceNumber: nextSeq, totalRuns: normalized.totalRuns, isLegalDelivery: normalized.isLegalDelivery, wicket: normalized.wicket?.type || null },
  }).catch(() => {});

  return { duplicate: false, delivery, ...synced };
}

export async function undoDeliveryEvent({ matchId, deliveryId, actorUserId, reason = '', io = null }) {
  const match = await Match.findById(matchId);
  if (!match) throw new NotFoundError('Match not found');
  const delivery = await Delivery.findOne({ _id: deliveryId, matchId });
  if (!delivery) throw new NotFoundError('Delivery not found');
  if (delivery.isUndone) throw new BadRequestError('Delivery has already been undone.');

  const innings = await Innings.findById(delivery.inningsId);
  if (!innings) throw new NotFoundError('Innings not found');

  // Cannot undo Innings 1 deliveries while Innings 2 has active deliveries
  if (innings.inningsNumber === 1) {
    const inn2 = await Innings.findOne({ matchId, inningsNumber: 2 }).lean();
    if (inn2) {
      const inn2ActiveBalls = await Delivery.countDocuments({ inningsId: inn2._id, isUndone: false });
      if (inn2ActiveBalls > 0) {
        throw new BadRequestError(
          'Cannot modify Innings 1 while Innings 2 has recorded deliveries. Undo all deliveries in Innings 2 first.'
        );
      }
    }
  }

  delivery.isUndone = true;
  delivery.undoneByUserId = actorUserId;
  delivery.undoneAt = new Date();
  delivery.correctionReason = reason || 'Undone by authorized scorer/admin';
  await delivery.save();

  // Reopen innings if it had closed because of the undone delivery
  if (innings.status === 'COMPLETED') {
    innings.status = 'IN_PROGRESS';
    innings.completionReason = null;
    innings.completedAt = null;
  }
  if (match.status === 'COMPLETED' && innings.inningsNumber === 2) {
    match.status = 'LIVE';
  }

  await Commentary.updateMany({ deliveryId: delivery._id }, { isDeleted: true });

  const synced = await syncInningsAndMatchSnapshot({ match, innings, io, actorUserId });

  await recordActivity({
    actorUserId,
    tournamentId: match.tournamentId,
    matchId: match._id,
    entityType: 'Delivery',
    entityId: delivery._id,
    action: 'DELIVERY_UNDONE',
    summary: `Undid delivery seq #${delivery.sequenceNumber} (${delivery.overNumber}.${delivery.ballInOver})`,
    before: { totalRuns: delivery.totalRuns, isLegalDelivery: delivery.isLegalDelivery, wicket: delivery.wicket?.type || null },
    after: { isUndone: true, newScore: `${synced.state.totalRuns}/${synced.state.wickets}` },
    reason: delivery.correctionReason,
  });

  return { delivery, ...synced };
}

export async function correctDeliveryEvent({ matchId, deliveryId, updates, actorUserId, reason, io = null }) {
  if (!reason || String(reason).trim().length < 3) {
    throw new BadRequestError('A reason is required when correcting a delivery.');
  }
  const match = await Match.findById(matchId);
  if (!match) throw new NotFoundError('Match not found');
  const delivery = await Delivery.findOne({ _id: deliveryId, matchId });
  if (!delivery) throw new NotFoundError('Delivery not found');
  if (delivery.isUndone) throw new BadRequestError('Cannot correct an undone delivery.');

  const innings = await Innings.findById(delivery.inningsId);
  if (!innings) throw new NotFoundError('Innings not found');

  // Cannot correct Innings 1 deliveries while Innings 2 has active deliveries
  if (innings.inningsNumber === 1) {
    const inn2 = await Innings.findOne({ matchId, inningsNumber: 2 }).lean();
    if (inn2) {
      const inn2ActiveBalls = await Delivery.countDocuments({ inningsId: inn2._id, isUndone: false });
      if (inn2ActiveBalls > 0) {
        throw new BadRequestError(
          'Cannot modify Innings 1 while Innings 2 has recorded deliveries. Undo all deliveries in Innings 2 first.'
        );
      }
    }
  }

  const before = {
    batterRuns: delivery.batterRuns,
    extras: delivery.extras,
    totalRuns: delivery.totalRuns,
    isLegalDelivery: delivery.isLegalDelivery,
    wicket: delivery.wicket,
  };

  const normalized = normalizeDeliveryEvent(
    {
      strikerId: updates.strikerId || delivery.strikerId,
      nonStrikerId: updates.nonStrikerId || delivery.nonStrikerId,
      bowlerId: updates.bowlerId || delivery.bowlerId,
      batterRuns: updates.batterRuns ?? delivery.batterRuns,
      overthrowRuns: updates.overthrowRuns ?? delivery.overthrowRuns,
      extras: updates.extras ?? delivery.extras,
      isWide: updates.isWide,
      isNoBall: updates.isNoBall,
      wicket: updates.wicket !== undefined ? updates.wicket : delivery.wicket,
    },
    match.rules
  );

  delivery.batterRuns = normalized.batterRuns;
  delivery.overthrowRuns = normalized.overthrowRuns;
  delivery.extras = normalized.extras;
  delivery.totalRuns = normalized.totalRuns;
  delivery.isLegalDelivery = normalized.isLegalDelivery;
  delivery.isBoundaryFour = normalized.isBoundaryFour;
  delivery.isBoundarySix = normalized.isBoundarySix;
  delivery.wicket = normalized.wicket;
  delivery.correctionReason = String(reason).trim();
  delivery.correctedByUserId = actorUserId;
  delivery.correctedAt = new Date();
  await delivery.save();

  const synced = await syncInningsAndMatchSnapshot({ match, innings, io, actorUserId });

  await recordActivity({
    actorUserId,
    tournamentId: match.tournamentId,
    matchId: match._id,
    entityType: 'Delivery',
    entityId: delivery._id,
    action: 'DELIVERY_CORRECTED',
    summary: `Corrected delivery seq #${delivery.sequenceNumber} (${delivery.overNumber}.${delivery.ballInOver})`,
    before,
    after: {
      batterRuns: delivery.batterRuns,
      extras: delivery.extras,
      totalRuns: delivery.totalRuns,
      isLegalDelivery: delivery.isLegalDelivery,
      wicket: delivery.wicket,
    },
    reason: delivery.correctionReason,
  });

  return { delivery, ...synced };
}

export async function reopenPreviousInnings({ matchId, actorUserId, io = null }) {
  const match = await Match.findById(matchId);
  if (!match) throw new NotFoundError('Match not found');
  if (match.status === 'COMPLETED' || match.status === 'ABANDONED') {
    throw new BadRequestError('Cannot reopen Innings 1 after a match is completed or abandoned.');
  }

  const inn1 = await Innings.findOne({ matchId, inningsNumber: 1 });
  if (!inn1) throw new NotFoundError('Innings 1 not found.');

  const inn2 = await Innings.findOne({ matchId, inningsNumber: 2 });
  if (inn2) {
    const activeInn2Balls = await Delivery.countDocuments({ inningsId: inn2._id, isUndone: false });
    if (activeInn2Balls > 0) {
      throw new BadRequestError(
        'Cannot go back to Innings 1 while Innings 2 has recorded deliveries. Undo all Innings 2 deliveries first.'
      );
    }
    // Clean up empty Innings 2 shell (and any already-undone deliveries/commentary tied to it)
    await Commentary.deleteMany({ inningsId: inn2._id });
    await Delivery.deleteMany({ inningsId: inn2._id });
    await Innings.deleteOne({ _id: inn2._id });
  }

  inn1.status = 'IN_PROGRESS';
  inn1.completionReason = null;
  inn1.completedAt = null;
  await inn1.save();

  match.currentInningsNumber = 1;
  match.status = 'LIVE';
  match.targetRuns = null;
  match.summary.battingTeamId = inn1.battingTeamId;
  match.summary.bowlingTeamId = inn1.bowlingTeamId;
  match.summary.requiredRunRate = null;
  match.summary.runsNeeded = null;
  match.summary.ballsRemaining = Math.max(0, inn1.oversLimit * 6 - (inn1.legalBalls || 0));
  match.summary.teamBScore =
    String(inn1.battingTeamId) === String(match.teamBId)
      ? match.summary.teamBScore
      : { runs: 0, wickets: 0, balls: 0, overs: '0.0' };
  match.summary.teamAScore =
    String(inn1.battingTeamId) === String(match.teamAId)
      ? match.summary.teamAScore
      : { runs: 0, wickets: 0, balls: 0, overs: '0.0' };
  await match.save();

  await recordActivity({
    actorUserId,
    tournamentId: match.tournamentId,
    matchId: match._id,
    entityType: 'Innings',
    entityId: inn1._id,
    action: 'INNINGS_REOPENED',
    summary: 'Returned to Innings 1 to review/undo the previous innings',
  });

  if (io) {
    io.to(`match:${match._id}`).emit('score:updated', {
      matchId: String(match._id),
      status: match.status,
      inningsNumber: 1,
      summary: match.summary,
    });
  }

  return { match, innings: inn1 };
}

export function formatScoreSummary(innings) {
  if (!innings) return '0/0 (0.0 ov)';
  return `${innings.totalRuns}/${innings.wickets} (${ballsToOversString(innings.legalBalls)} ov)`;
}
