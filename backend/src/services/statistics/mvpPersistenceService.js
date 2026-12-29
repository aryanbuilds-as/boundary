import {
  Match,
  Tournament,
  Team,
  PlayerProfile,
  Innings,
  Delivery,
  MvpCalculation,
  ManOfTheMatchAward,
  ManOfTheMatchAuditLog,
} from '../../models/index.js';
import { calculateMatchMvp } from './mvpService.js';
import { NotFoundError, BadRequestError } from '../../utils/errors.js';

/**
 * Loads authoritative match context, computes MVP v1.0, persists snapshot,
 * and on COMPLETED status automatically declares Man of the Match (without admin approval).
 * If an award was previously overridden by an admin, recalculation NEVER silently replaces it.
 */
export async function recalculateAndPersistMatchMvp(
  matchId,
  { io = null, actorUserId = null, reason = null, preloaded = null } = {}
) {
  const match = preloaded?.match
    ? (typeof preloaded.match.toObject === 'function' ? preloaded.match.toObject() : preloaded.match)
    : await Match.findById(matchId).lean();
  if (!match) throw new NotFoundError('Match not found');

  const isClosed = match.status === 'COMPLETED' || match.status === 'ABANDONED';

  const [tournament, teams, innings, deliveries] = await Promise.all([
    preloaded?.tournament
      ? Promise.resolve(preloaded.tournament)
      : match.tournamentId
        ? Tournament.findById(match.tournamentId).select('mvpBenchmarks format').lean()
        : Promise.resolve(null),
    preloaded?.teams
      ? Promise.resolve(preloaded.teams)
      : Team.find({ _id: { $in: [match.teamAId, match.teamBId] } }).select('name shortName').lean(),
    preloaded?.innings
      ? Promise.resolve(preloaded.innings)
      : Innings.find({ matchId }).sort({ inningsNumber: 1 }).lean(),
    preloaded?.deliveries
      ? Promise.resolve(preloaded.deliveries)
      : Delivery.find({ matchId, isUndone: false }).sort({ sequenceNumber: 1 }).lean(),
  ]);

  const teamMetaMap = {};
  for (const t of teams) {
    teamMetaMap[String(t._id)] = { name: t.name, shortName: t.shortName };
  }

  // Collect all participating player IDs from Playing XIs + deliveries
  const eligibleEntries = [];
  const playerTeamMap = {};
  for (const entry of match.playingXiTeamA || []) {
    const pid = String(entry.playerId);
    eligibleEntries.push({ playerId: pid, teamId: String(match.teamAId) });
    playerTeamMap[pid] = String(match.teamAId);
  }
  for (const entry of match.playingXiTeamB || []) {
    const pid = String(entry.playerId);
    eligibleEntries.push({ playerId: pid, teamId: String(match.teamBId) });
    playerTeamMap[pid] = String(match.teamBId);
  }
  const allPlayerIds = new Set(Object.keys(playerTeamMap));
  for (const d of deliveries) {
    allPlayerIds.add(String(d.strikerId));
    allPlayerIds.add(String(d.nonStrikerId));
    allPlayerIds.add(String(d.bowlerId));
    if (d.wicket?.fielderId) allPlayerIds.add(String(d.wicket.fielderId));
    if (d.wicket?.assistingFielderId) allPlayerIds.add(String(d.wicket.assistingFielderId));
    if (d.runSaved?.fielderId) allPlayerIds.add(String(d.runSaved.fielderId));
  }

  const preloadedPlayers = preloaded?.playerMap || null;
  const missingIds = preloadedPlayers
    ? [...allPlayerIds].filter((id) => !preloadedPlayers[id])
    : [...allPlayerIds];

  const fetchedProfiles =
    missingIds.length > 0
      ? await PlayerProfile.find({ _id: { $in: missingIds } }).select('fullName photoUrl').lean()
      : [];

  const playerMetaMap = {};
  for (const id of allPlayerIds) {
    const p = preloadedPlayers?.[id];
    if (p) {
      playerMetaMap[id] = {
        fullName: p.fullName,
        photoUrl: p.photoUrl || null,
        teamId: playerTeamMap[id] || null,
      };
    }
  }
  for (const p of fetchedProfiles) {
    const id = String(p._id);
    playerMetaMap[id] = {
      fullName: p.fullName,
      photoUrl: p.photoUrl || null,
      teamId: playerTeamMap[id] || null,
    };
  }

  const result = calculateMatchMvp({
    matchStatus: match.status,
    format: match.format || tournament?.format || 'T20',
    customBenchmarks: tournament?.mvpBenchmarks || null,
    winningTeamId: match.result?.winnerTeamId || null,
    innings,
    deliveries,
    playerMetaMap,
    teamMetaMap,
    eligiblePlayerIds: eligibleEntries,
  });

  // Skip original-final lookup while live (only ever relevant when result.status === 'FINAL')
  const [, existingOriginal] = await Promise.all([
    MvpCalculation.updateMany({ matchId, isLatest: true }, { isLatest: false }),
    result.status === 'FINAL'
      ? MvpCalculation.findOne({ matchId, isOriginalFinal: true }).select('_id').lean()
      : Promise.resolve(null),
  ]);
  const isOriginalFinal = result.status === 'FINAL' && !existingOriginal;

  const calculationDoc = await MvpCalculation.create({
    matchId,
    status: result.status,
    formulaVersion: result.formulaVersion,
    benchmarks: result.benchmarks,
    isLatest: true,
    isOriginalFinal,
    winningTeamId: result.winningTeamId,
    selectionRuleApplied: result.selectionRuleApplied,
    tieBreakApplied: result.tieBreakApplied,
    unavailableReason: result.unavailableReason,
    systemGeneratedWinnerId: result.systemGeneratedWinnerId,
    playerScores: result.playerScores,
    topThree: result.topThree,
  });

  // Emit live MVP leaderboard update after persistence
  if (io) {
    io.to(`match:${matchId}`).emit('mvp:leaderboard:updated', {
      matchId: String(matchId),
      status: result.status,
      formulaVersion: result.formulaVersion,
      topThree: result.topThree,
      calculatedAt: calculationDoc.calculatedAt,
    });
  }

  // Skip MOTM lookup completely while match is still live
  let awardDoc = null;
  if (isClosed) {
    awardDoc = await ManOfTheMatchAward.findOne({ matchId });
    if (!awardDoc) {
      // Automatic system declaration — NO admin approval required!
      awardDoc = await ManOfTheMatchAward.create({
        matchId,
        awardStatus: result.status === 'FINAL' ? 'DECLARED' : 'UNAVAILABLE',
        source: 'SYSTEM',
        formulaVersion: result.formulaVersion,
        originalCalculationId: calculationDoc._id,
        systemGeneratedWinnerId: result.systemGeneratedWinnerId,
        systemGeneratedWinnerScore: result.systemGeneratedWinner?.finalScore ?? null,
        systemGeneratedBreakdown: result.systemGeneratedWinner || null,
        currentOfficialWinnerId: result.systemGeneratedWinnerId,
        currentOfficialWinnerScore: result.systemGeneratedWinner?.finalScore ?? null,
        currentOfficialBreakdown: result.systemGeneratedWinner || null,
        selectionRuleApplied: result.selectionRuleApplied,
        tieBreakApplied: result.tieBreakApplied,
        unavailableReason: result.unavailableReason,
        declaredAt: new Date(),
      });

      await ManOfTheMatchAuditLog.create({
        matchId,
        action: 'SYSTEM_DECLARED',
        actorUserId: actorUserId || null,
        originalSystemWinnerId: result.systemGeneratedWinnerId,
        originalSystemWinnerScore: result.systemGeneratedWinner?.finalScore ?? null,
        originalSystemBreakdown: result.systemGeneratedWinner || null,
        previousOfficialWinnerId: null,
        newOfficialWinnerId: result.systemGeneratedWinnerId,
        oldValues: null,
        newValues: {
          source: 'SYSTEM',
          awardStatus: awardDoc.awardStatus,
          winnerId: result.systemGeneratedWinnerId,
          score: result.systemGeneratedWinner?.finalScore ?? null,
          selectionRuleApplied: result.selectionRuleApplied,
        },
        reason: reason || 'Automatic system-generated declaration on match completion.',
        formulaVersion: result.formulaVersion,
      });

      if (io) {
        io.to(`match:${matchId}`).emit('man-of-the-match:declared', buildPublicAwardPayload(awardDoc));
      }
    } else if (awardDoc.source === 'ADMIN_OVERRIDE') {
      // CRITICAL: Never silently replace an admin-selected winner during recalculation!
      await ManOfTheMatchAuditLog.create({
        matchId,
        action: 'RECALCULATED_PRESERVED',
        actorUserId: actorUserId || null,
        originalSystemWinnerId: awardDoc.systemGeneratedWinnerId,
        originalSystemWinnerScore: awardDoc.systemGeneratedWinnerScore,
        originalSystemBreakdown: awardDoc.systemGeneratedBreakdown,
        previousOfficialWinnerId: awardDoc.currentOfficialWinnerId,
        newOfficialWinnerId: awardDoc.currentOfficialWinnerId,
        oldValues: { currentOfficialWinnerId: String(awardDoc.currentOfficialWinnerId) },
        newValues: {
          recalculatedSystemWinnerId: result.systemGeneratedWinnerId,
          recalculatedSystemScore: result.systemGeneratedWinner?.finalScore ?? null,
          preservedOfficialWinnerId: String(awardDoc.currentOfficialWinnerId),
        },
        reason: reason || 'Scores recalculated; existing admin override preserved.',
        formulaVersion: result.formulaVersion,
      });
    } else if (awardDoc.source === 'SYSTEM' && result.status === 'FINAL') {
      // No admin override exists yet; refresh calculation metadata while preserving original snapshot reference
      awardDoc.awardStatus = 'DECLARED';
      awardDoc.currentOfficialWinnerId = result.systemGeneratedWinnerId;
      awardDoc.currentOfficialWinnerScore = result.systemGeneratedWinner?.finalScore ?? null;
      awardDoc.currentOfficialBreakdown = result.systemGeneratedWinner || null;
      awardDoc.selectionRuleApplied = result.selectionRuleApplied;
      awardDoc.tieBreakApplied = result.tieBreakApplied;
      await awardDoc.save();
    }
  }

  return { calculation: calculationDoc, award: awardDoc };
}

/**
 * Public-safe serializer for Man of the Match award.
 * NEVER exposes private override reasons, admin identity, or original system pick when overridden.
 */
export function buildPublicAwardPayload(award) {
  if (!award) return null;
  const a = typeof award.toObject === 'function' ? award.toObject() : award;
  return {
    matchId: String(a.matchId),
    awardStatus: a.awardStatus,
    descriptor: a.source === 'SYSTEM' ? 'System-Generated Award' : 'Official Award',
    source: a.source === 'SYSTEM' ? 'SYSTEM' : 'OFFICIAL',
    formulaVersion: a.formulaVersion,
    winner: a.currentOfficialBreakdown || null,
    winnerId: a.currentOfficialWinnerId ? String(a.currentOfficialWinnerId) : null,
    finalScore: a.currentOfficialWinnerScore,
    tieBreakApplied: a.source === 'SYSTEM' ? a.tieBreakApplied : null,
    unavailableReason: a.unavailableReason || null,
    declaredAt: a.declaredAt,
  };
}

/**
 * Authorized tournament-admin / platform-admin override of Man of the Match.
 */
export async function overrideManOfTheMatch({ matchId, newWinnerPlayerId, reason, actorUserId, io = null }) {
  if (!reason || String(reason).trim().length < 5) {
    throw new BadRequestError('A reason (at least 5 characters) is required to override Man of the Match.');
  }

  const match = await Match.findById(matchId).lean();
  if (!match) throw new NotFoundError('Match not found');
  if (match.status !== 'COMPLETED') {
    throw new BadRequestError('Man of the Match can only be overridden after the match is completed.');
  }

  let award = await ManOfTheMatchAward.findOne({ matchId });
  if (!award) {
    const res = await recalculateAndPersistMatchMvp(matchId, { io, actorUserId });
    award = res.award;
  }

  // Ensure newWinnerPlayerId is an eligible participating player from either team
  const latestCalc = await MvpCalculation.findOne({ matchId, isLatest: true }).lean();
  const candidateScore = latestCalc?.playerScores?.find(
    (p) => String(p.playerId) === String(newWinnerPlayerId)
  );

  if (!candidateScore) {
    throw new BadRequestError('Selected player is not an eligible participating player in this match.');
  }

  const previousWinnerId = award.currentOfficialWinnerId;
  const previousScore = award.currentOfficialWinnerScore;
  const previousSource = award.source;

  award.source = 'ADMIN_OVERRIDE';
  award.awardStatus = 'DECLARED';
  award.currentOfficialWinnerId = candidateScore.playerId;
  award.currentOfficialWinnerScore = candidateScore.finalScore;
  award.currentOfficialBreakdown = candidateScore;
  award.overriddenAt = new Date();
  award.overriddenByUserId = actorUserId;
  await award.save();

  const auditEntry = await ManOfTheMatchAuditLog.create({
    matchId,
    action: 'ADMIN_OVERRIDE',
    actorUserId,
    originalSystemWinnerId: award.systemGeneratedWinnerId,
    originalSystemWinnerScore: award.systemGeneratedWinnerScore,
    originalSystemBreakdown: award.systemGeneratedBreakdown,
    previousOfficialWinnerId: previousWinnerId,
    newOfficialWinnerId: candidateScore.playerId,
    oldValues: {
      source: previousSource,
      officialWinnerId: previousWinnerId ? String(previousWinnerId) : null,
      officialWinnerScore: previousScore,
    },
    newValues: {
      source: 'ADMIN_OVERRIDE',
      officialWinnerId: String(candidateScore.playerId),
      officialWinnerScore: candidateScore.finalScore,
    },
    reason: String(reason).trim(),
    formulaVersion: award.formulaVersion,
  });

  if (io) {
    io.to(`match:${matchId}`).emit('man-of-the-match:overridden', buildPublicAwardPayload(award));
  }

  return { award, auditEntry };
}
