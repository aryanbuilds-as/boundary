import { Router } from 'express';
import {
  Match,
  Innings,
  Delivery,
  Commentary,
  Tournament,
  Team,
  TeamPlayer,
  PlayerProfile,
  PlayerProfileLinkAuditLog,
  ScoringAssignment,
  MatchAdminAssignment,
  User,
  MvpCalculation,
  ManOfTheMatchAward,
  ManOfTheMatchAuditLog,
} from '../models/index.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { authenticate, optionalAuthenticate } from '../middleware/auth.js';
import {
  requireTournamentAdmin,
  requireMatchAdmin,
  requireMatchScorer,
  requireMotmAdmin,
} from '../middleware/authorize.js';
import { validate } from '../middleware/validate.js';
import {
  updateMatchSchema,
  createPlayerSchema,
  quickMatchSchema,
  quickMatchPlayerSchema,
  completeMatchPlayerSchema,
  assignScorerSchema,
  assignMatchAdminSchema,
  startInningsSchema,
  recordDeliverySchema,
  correctDeliverySchema,
  undoDeliverySchema,
  overrideMotmSchema,
  commentarySchema,
} from '../validators/schemas.js';
import {
  recordDeliveryEvent,
  undoDeliveryEvent,
  correctDeliveryEvent,
  reopenPreviousInnings,
  invalidateMatchPlayerCache,
} from '../services/scoring/matchScoringService.js';
import {
  recalculateAndPersistMatchMvp,
  buildPublicAwardPayload,
  overrideManOfTheMatch,
} from '../services/statistics/mvpPersistenceService.js';
import {
  canManageManOfTheMatch,
  canScoreMatch,
  isMatchAdmin,
  invalidateMatchPermissionCache,
} from '../services/permissions/permissionService.js';
import { recordActivity } from '../services/auditService.js';
import { createNotification } from '../services/notificationService.js';
import { normalizePhone, isValidNormalizedPhone } from '../utils/phone.js';
import { serializePublicUser, serializePublicPlayer, serializeAdminPlayer } from '../utils/serializers.js';
import { BadRequestError, ForbiddenError, NotFoundError } from '../utils/errors.js';

const router = Router();

function enrichScorecardNames(inningsList = [], playerMap = {}) {
  return inningsList.map((inn) => {
    const sc = inn.scorecard || {};
    const getName = (id, fallback) => {
      const p = id ? playerMap[String(id)] : null;
      return p?.fullName || fallback;
    };
    return {
      ...inn,
      scorecard: {
        ...sc,
        batting: (sc.batting || []).map((b) => ({
          ...b,
          name: b.name && !b.name.startsWith('Unknown') ? b.name : getName(b.playerId, b.name || 'Batter'),
        })),
        bowling: (sc.bowling || []).map((bw) => ({
          ...bw,
          name: bw.name && !bw.name.startsWith('Unknown') ? bw.name : getName(bw.playerId, bw.name || 'Bowler'),
        })),
        fallOfWickets: (sc.fallOfWickets || []).map((f) => ({
          ...f,
          playerName: f.playerName && !f.playerName.startsWith('Unknown') ? f.playerName : getName(f.playerId, f.playerName || 'Batter'),
        })),
        partnerships: (sc.partnerships || []).map((pt) => ({
          ...pt,
          batterAName: pt.batterAName && pt.batterAName !== 'Batter' ? pt.batterAName : getName(pt.batterAId, 'Batter'),
          batterBName: pt.batterBName && pt.batterBName !== 'Batter' ? pt.batterBName : getName(pt.batterBId, 'Batter'),
        })),
      },
    };
  });
}

// Helper to derive a short code from a team name (e.g. "Street Kings" -> "STK")
function deriveTeamShortName(name, fallback = 'TM') {
  const words = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return words
      .map((w) => w[0])
      .join('')
      .slice(0, 4)
      .toUpperCase();
  }
  const clean = String(name || '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  return (clean.slice(0, 3) || fallback).padEnd(2, 'X');
}

// POST /api/v1/matches/quick — create a standalone single match (no tournament needed)
// Teams can be created by name alone; player profiles can be added with just names and completed later.
router.post(
  '/quick',
  authenticate,
  validate(quickMatchSchema),
  asyncHandler(async (req, res) => {
    const {
      teamAName,
      teamAShortName,
      teamAPlayers = [],
      teamBName,
      teamBShortName,
      teamBPlayers = [],
      title,
      venue,
      scheduledAt,
      format,
      oversPerInnings,
      playersPerTeam,
    } = req.body;

    if (teamAName.trim().toLowerCase() === teamBName.trim().toLowerCase()) {
      throw new BadRequestError('Team A and Team B must have different names.');
    }

    const [teamA, teamB] = await Promise.all([
      Team.create({
        name: teamAName.trim(),
        shortName: (teamAShortName?.trim() || deriveTeamShortName(teamAName, 'TA')).toUpperCase(),
        primaryColor: '#0F2544',
        createdByUserId: req.user._id,
      }),
      Team.create({
        name: teamBName.trim(),
        shortName: (teamBShortName?.trim() || deriveTeamShortName(teamBName, 'TB')).toUpperCase(),
        primaryColor: '#076C50',
        createdByUserId: req.user._id,
      }),
    ]);

    const cleanNames = (arr) =>
      [...new Set((arr || []).map((n) => String(n || '').trim()).filter(Boolean))];
    const namesA = cleanNames(teamAPlayers);
    const namesB = cleanNames(teamBPlayers);

    const maxSquad = Math.max(playersPerTeam || 11, namesA.length, namesB.length, 2);

    const match = await Match.create({
      tournamentId: null,
      isStandalone: true,
      matchNumber: 1,
      title: title?.trim() || `${teamA.name} vs ${teamB.name}`,
      teamAId: teamA._id,
      teamBId: teamB._id,
      venue: venue?.trim() || '',
      scheduledAt: scheduledAt ? new Date(scheduledAt) : new Date(),
      format: format || 'CUSTOM',
      oversPerInnings: oversPerInnings || 10,
      maxOversPerBowler: Math.max(1, Math.ceil((oversPerInnings || 10) / 5)),
      playersPerTeam: Math.min(15, maxSquad),
      status: 'SCHEDULED',
      createdByUserId: req.user._id,
    });

    const createQuickSquad = async (names, teamDoc) => {
      if (names.length === 0) return [];
      const createdProfiles = await PlayerProfile.insertMany(
        names.map((fullName) => ({
          fullName,
          phone: null,
          normalizedPhone: null,
          isProfileComplete: false,
          userId: null,
          profileStatus: 'UNCLAIMED',
          createdByUserId: req.user._id,
          createdByTournamentId: null,
          createdByMatchId: match._id,
        }))
      );
      await TeamPlayer.insertMany(
        createdProfiles.map((p) => ({
          teamId: teamDoc._id,
          playerId: p._id,
          tournamentId: null,
          addedByUserId: req.user._id,
        }))
      );
      return createdProfiles;
    };

    const [playersA, playersB] = await Promise.all([
      createQuickSquad(namesA, teamA),
      createQuickSquad(namesB, teamB),
    ]);

    if (playersA.length > 0 || playersB.length > 0) {
      match.playingXiTeamA = playersA.map((p) => ({ playerId: p._id, isCaptain: false, isWicketkeeper: false }));
      match.playingXiTeamB = playersB.map((p) => ({ playerId: p._id, isCaptain: false, isWicketkeeper: false }));
      await match.save();
    }

    recordActivity({
      actorUserId: req.user._id,
      matchId: match._id,
      entityType: 'Match',
      entityId: match._id,
      action: 'STANDALONE_MATCH_CREATED',
      summary: `Created quick match: ${teamA.name} vs ${teamB.name} (${match.oversPerInnings} ov)`,
    }).catch(() => {});

    res.status(201).json({
      success: true,
      data: {
        match,
        teamA,
        teamB,
        playersA: playersA.map(serializeAdminPlayer),
        playersB: playersB.map(serializeAdminPlayer),
      },
    });
  })
);

// GET /api/v1/matches (public listing with optional status filter, or ?mine=true for standalone matches)
router.get(
  '/',
  optionalAuthenticate,
  asyncHandler(async (req, res) => {
    const filter = {};
    if (req.query.status) {
      filter.status = { $in: String(req.query.status).split(',') };
    }
    if (req.query.format) filter.format = req.query.format;
    if (req.query.tournamentId) filter.tournamentId = req.query.tournamentId;

    if (req.query.mine === 'true') {
      if (!req.user) {
        return res.json({ success: true, data: { matches: [] } });
      }
      filter.isStandalone = true;
      filter.createdByUserId = req.user._id;
    } else if (!filter.tournamentId) {
      // Include public tournament matches AND standalone single matches
      const publicTournaments = await Tournament.find({ visibility: { $ne: 'PRIVATE' } }).select('_id').lean();
      filter.$or = [
        { tournamentId: { $in: publicTournaments.map((t) => t._id) } },
        { isStandalone: true },
        { tournamentId: null },
      ];
    }

    const matches = await Match.find(filter)
      .sort({ status: 1, scheduledAt: -1 })
      .limit(50)
      .populate('teamAId', 'name shortName logoUrl primaryColor')
      .populate('teamBId', 'name shortName logoUrl primaryColor')
      .populate('tournamentId', 'name slug format')
      .lean();

    res.json({ success: true, data: { matches } });
  })
);

// GET /api/v1/matches/:matchId/live — authoritative match snapshot + active innings + current MVP/MOTM
router.get(
  '/:matchId/live',
  optionalAuthenticate,
  asyncHandler(async (req, res) => {
    const match = await Match.findById(req.params.matchId)
      .populate('teamAId', 'name shortName logoUrl primaryColor')
      .populate('teamBId', 'name shortName logoUrl primaryColor')
      .populate('tournamentId', 'name slug format location visibility')
      .lean();
    if (!match) throw new NotFoundError('Match not found');

    const isFinished = match.status === 'COMPLETED' || match.status === 'ABANDONED';
    const [inningsList, latestMvp, award, squadMemberships] = await Promise.all([
      Innings.find({ matchId: match._id }).sort({ inningsNumber: 1 }).lean(),
      isFinished
        ? MvpCalculation.findOne({ matchId: match._id, isLatest: true }).lean()
        : Promise.resolve(null),
      isFinished
        ? ManOfTheMatchAward.findOne({ matchId: match._id }).lean()
        : Promise.resolve(null),
      TeamPlayer.find({
        tournamentId: match.tournamentId ? (match.tournamentId?._id || match.tournamentId) : null,
        teamId: { $in: [match.teamAId?._id || match.teamAId, match.teamBId?._id || match.teamBId] },
        isActive: true,
      })
        .select('teamId playerId')
        .lean(),
    ]);

    const teamAIdStr = String(match.teamAId?._id || match.teamAId);
    const teamBIdStr = String(match.teamBId?._id || match.teamBId);
    const squadTeamA = [];
    const squadTeamB = [];
    const playerIdSet = new Set([
      ...(match.playingXiTeamA || []).map((p) => String(p.playerId)),
      ...(match.playingXiTeamB || []).map((p) => String(p.playerId)),
    ]);
    for (const m of squadMemberships) {
      const pid = String(m.playerId);
      playerIdSet.add(pid);
      if (String(m.teamId) === teamAIdStr) squadTeamA.push(pid);
      else if (String(m.teamId) === teamBIdStr) squadTeamB.push(pid);
    }

    const profiles = await PlayerProfile.find({ _id: { $in: [...playerIdSet] } })
      .select('fullName playingRole jerseyNumber photoUrl')
      .lean();
    const playerMap = {};
    for (const p of profiles) playerMap[String(p._id)] = serializePublicPlayer(p);

    const canScore = req.user ? await canScoreMatch(req.user, match._id) : false;
    const canManageMotm = req.user ? await canManageManOfTheMatch(req.user, match._id) : false;
    const canManagePlayers = req.user ? await isMatchAdmin(req.user, match._id) : false;

    res.json({
      success: true,
      data: {
        match,
        innings: enrichScorecardNames(inningsList, playerMap),
        players: playerMap,
        squadTeamA,
        squadTeamB,
        mvpLeaderboard: latestMvp
          ? {
              status: latestMvp.status,
              formulaVersion: latestMvp.formulaVersion,
              benchmarks: latestMvp.benchmarks,
              topThree: latestMvp.topThree,
              unavailableReason: latestMvp.unavailableReason || null,
              calculatedAt: latestMvp.calculatedAt,
            }
          : null,
        manOfTheMatch: award ? buildPublicAwardPayload(award) : null,
        permissions: { canScore, canManageMotm, canManagePlayers },
      },
    });
  })
);

// GET /api/v1/matches/:matchId/scorecard
router.get(
  '/:matchId/scorecard',
  asyncHandler(async (req, res) => {
    const match = await Match.findById(req.params.matchId)
      .populate('teamAId', 'name shortName logoUrl')
      .populate('teamBId', 'name shortName logoUrl')
      .lean();
    if (!match) throw new NotFoundError('Match not found');
    const innings = await Innings.find({ matchId: match._id }).sort({ inningsNumber: 1 }).lean();
    const idSet = new Set();
    for (const inn of innings) {
      for (const b of inn.scorecard?.batting || []) idSet.add(String(b.playerId));
      for (const bw of inn.scorecard?.bowling || []) idSet.add(String(bw.playerId));
      for (const f of inn.scorecard?.fallOfWickets || []) idSet.add(String(f.playerId));
    }
    const profiles = await PlayerProfile.find({ _id: { $in: [...idSet] } }).select('fullName').lean();
    const playerMap = {};
    for (const p of profiles) playerMap[String(p._id)] = p;
    res.json({ success: true, data: { match, innings: enrichScorecardNames(innings, playerMap) } });
  })
);

// GET /api/v1/matches/:matchId/commentary
router.get(
  '/:matchId/commentary',
  asyncHandler(async (req, res) => {
    const commentary = await Commentary.find({ matchId: req.params.matchId, isDeleted: false })
      .sort({ createdAt: -1 })
      .limit(120)
      .lean();
    res.json({ success: true, data: { commentary } });
  })
);

// POST /api/v1/matches/:matchId/commentary (scorer or admin)
router.post(
  '/:matchId/commentary',
  authenticate,
  requireMatchScorer('matchId'),
  validate(commentarySchema),
  asyncHandler(async (req, res) => {
    const entry = await Commentary.create({
      matchId: req.params.matchId,
      inningsId: req.body.inningsId || null,
      overLabel: req.body.overLabel || '',
      text: req.body.text,
      tag: 'MANUAL',
      isAuto: false,
      createdByUserId: req.user._id,
    });
    const io = req.app.get('io');
    if (io) io.to(`match:${req.params.matchId}`).emit('commentary:added', entry);
    res.status(201).json({ success: true, data: { commentary: entry } });
  })
);

// PATCH /api/v1/matches/:matchId (match setup, toss, playing XI, status)
router.patch(
  '/:matchId',
  authenticate,
  requireMatchAdmin('matchId'),
  validate(updateMatchSchema),
  asyncHandler(async (req, res) => {
    const match = await Match.findById(req.params.matchId);
    if (!match) throw new NotFoundError('Match not found');

    const prevStatus = match.status;
    if (req.body.venue !== undefined) match.venue = req.body.venue;
    if (req.body.scheduledAt !== undefined) match.scheduledAt = new Date(req.body.scheduledAt);
    if (req.body.oversPerInnings !== undefined) match.oversPerInnings = req.body.oversPerInnings;
    if (req.body.toss !== undefined) match.toss = req.body.toss;
    if (req.body.playingXiTeamA !== undefined) match.playingXiTeamA = req.body.playingXiTeamA;
    if (req.body.playingXiTeamB !== undefined) match.playingXiTeamB = req.body.playingXiTeamB;
    if (req.body.result !== undefined) match.result = req.body.result;
    if (req.body.status !== undefined) {
      match.status = req.body.status;
      if (req.body.status === 'COMPLETED' && !match.completedAt) {
        match.completedAt = new Date();
      }
    }
    await match.save();
    invalidateMatchPlayerCache(match._id);
    const io = req.app.get('io');
    if (prevStatus !== match.status && (match.status === 'COMPLETED' || match.status === 'ABANDONED')) {
      await recalculateAndPersistMatchMvp(match._id, { io, actorUserId: req.user._id });
    }

    await recordActivity({
      actorUserId: req.user._id,
      tournamentId: match.tournamentId,
      matchId: match._id,
      entityType: 'Match',
      entityId: match._id,
      action: 'MATCH_UPDATED',
      summary: `Updated match setup/status (${prevStatus} → ${match.status})`,
    });

    res.json({ success: true, data: { match } });
  })
);

// GET /api/v1/matches/:matchId/players (admin list of players for this match, including incomplete profiles)
router.get(
  '/:matchId/players',
  authenticate,
  requireMatchAdmin('matchId'),
  asyncHandler(async (req, res) => {
    const match = await Match.findById(req.params.matchId).lean();
    if (!match) throw new NotFoundError('Match not found');

    const members = await TeamPlayer.find({
      tournamentId: match.tournamentId || null,
      teamId: { $in: [match.teamAId, match.teamBId] },
      isActive: true,
    })
      .populate('teamId', 'name shortName primaryColor')
      .populate('playerId')
      .lean();

    const players = members
      .filter((m) => m.playerId)
      .map((m) => ({
        ...serializeAdminPlayer(m.playerId),
        team: m.teamId
          ? { _id: m.teamId._id, name: m.teamId.name, shortName: m.teamId.shortName, primaryColor: m.teamId.primaryColor }
          : null,
      }));

    res.json({ success: true, data: { players } });
  })
);

// POST /api/v1/matches/:matchId/players (match-scoped admin may create player profiles;
// phone is optional on standalone quick matches so profiles can be completed later!)
router.post(
  '/:matchId/players',
  authenticate,
  requireMatchAdmin('matchId'),
  validate(quickMatchPlayerSchema),
  asyncHandler(async (req, res) => {
    const match = await Match.findById(req.params.matchId);
    if (!match) throw new NotFoundError('Match not found');

    if (req.body.teamId && ![String(match.teamAId), String(match.teamBId)].includes(String(req.body.teamId))) {
      throw new ForbiddenError('Match admin may only add players to the teams in this match.');
    }

    const rawPhone = String(req.body.phone || '').trim();
    let normalizedPhone = null;
    if (rawPhone) {
      normalizedPhone = normalizePhone(rawPhone);
      if (!isValidNormalizedPhone(normalizedPhone)) {
        throw new BadRequestError('Please enter a valid mobile number (e.g. +919876543210).');
      }
    } else if (!match.isStandalone && match.tournamentId) {
      throw new BadRequestError('Mobile number is required when adding players to a tournament match.');
    }

    const profile = await PlayerProfile.create({
      fullName: req.body.fullName,
      phone: rawPhone || null,
      normalizedPhone,
      isProfileComplete: Boolean(normalizedPhone),
      email: req.body.email || null,
      playingRole: req.body.playingRole || null,
      jerseyNumber: req.body.jerseyNumber ?? null,
      userId: null,
      profileStatus: 'UNCLAIMED',
      createdByUserId: req.user._id,
      createdByTournamentId: match.tournamentId || null,
      createdByMatchId: match._id,
    });

    if (req.body.teamId) {
      await TeamPlayer.create({
        teamId: req.body.teamId,
        playerId: profile._id,
        tournamentId: match.tournamentId || null,
        jerseyNumber: profile.jerseyNumber,
        addedByUserId: req.user._id,
      });
      // For standalone matches, automatically include the newly added player in Playing XI
      if (match.isStandalone || !match.tournamentId) {
        if (String(req.body.teamId) === String(match.teamAId)) {
          match.playingXiTeamA.push({ playerId: profile._id, isCaptain: false, isWicketkeeper: false });
        } else {
          match.playingXiTeamB.push({ playerId: profile._id, isCaptain: false, isWicketkeeper: false });
        }
        await match.save();
      }
    }
    invalidateMatchPlayerCache(match._id);

    await PlayerProfileLinkAuditLog.create({
      playerProfileId: profile._id,
      action: 'PROFILE_CREATED',
      actorUserId: req.user._id,
      note: `Created by match-scoped admin within match ${match._id}${normalizedPhone ? '' : ' (incomplete profile — phone pending)'}`,
    });

    res.status(201).json({ success: true, data: { player: serializeAdminPlayer(profile) } });
  })
);

// PATCH /api/v1/matches/:matchId/players/:playerId — complete or update player profile later
// Keeps the exact same PlayerProfile._id so all past match performances remain mapped!
router.patch(
  '/:matchId/players/:playerId',
  authenticate,
  requireMatchAdmin('matchId'),
  validate(completeMatchPlayerSchema),
  asyncHandler(async (req, res) => {
    const match = await Match.findById(req.params.matchId).lean();
    if (!match) throw new NotFoundError('Match not found');

    const membership = await TeamPlayer.findOne({
      tournamentId: match.tournamentId || null,
      teamId: { $in: [match.teamAId, match.teamBId] },
      playerId: req.params.playerId,
      isActive: true,
    }).lean();
    if (!membership) {
      throw new ForbiddenError('This player does not belong to this match.');
    }

    const profile = await PlayerProfile.findById(req.params.playerId);
    if (!profile) throw new NotFoundError('Player profile not found');

    if (req.body.fullName !== undefined) profile.fullName = req.body.fullName;
    if (req.body.email !== undefined) profile.email = req.body.email || null;
    if (req.body.playingRole !== undefined) profile.playingRole = req.body.playingRole || null;
    if (req.body.jerseyNumber !== undefined) profile.jerseyNumber = req.body.jerseyNumber ?? null;
    if (req.body.battingStyle !== undefined) profile.battingStyle = req.body.battingStyle || null;
    if (req.body.bowlingStyle !== undefined) profile.bowlingStyle = req.body.bowlingStyle || null;

    if (req.body.phone !== undefined) {
      const rawPhone = String(req.body.phone || '').trim();
      if (rawPhone) {
        const normalizedPhone = normalizePhone(rawPhone);
        if (!isValidNormalizedPhone(normalizedPhone)) {
          throw new BadRequestError('Please enter a valid mobile number (e.g. +919876543210).');
        }
        profile.phone = rawPhone;
        profile.normalizedPhone = normalizedPhone;
        profile.isProfileComplete = true;
      } else {
        profile.phone = null;
        profile.normalizedPhone = null;
        profile.isProfileComplete = false;
      }
    }

    await profile.save();
    invalidateMatchPlayerCache(match._id);
    res.json({ success: true, data: { player: serializeAdminPlayer(profile) } });
  })
);

// --- Scorer Assignments ---
router.get(
  '/:matchId/scorer-assignments',
  authenticate,
  requireMotmAdmin('matchId'),
  asyncHandler(async (req, res) => {
    const assignments = await ScoringAssignment.find({ matchId: req.params.matchId })
      .sort({ createdAt: -1 })
      .populate('userId', 'name username avatarUrl')
      .populate('assignedByUserId', 'name username')
      .populate('revokedByUserId', 'name username')
      .lean();
    res.json({ success: true, data: { assignments } });
  })
);

router.post(
  '/:matchId/scorer-assignments',
  authenticate,
  requireMotmAdmin('matchId'),
  validate(assignScorerSchema),
  asyncHandler(async (req, res) => {
    const match = await Match.findById(req.params.matchId).lean();
    if (!match) throw new NotFoundError('Match not found');
    const targetUser = await User.findById(req.body.userId).lean();
    if (!targetUser || !targetUser.isActive) throw new NotFoundError('Registered user not found');

    // Revoke any previous active scorer (one active scorer per match in first release)
    await ScoringAssignment.updateMany(
      { matchId: match._id, status: 'ACTIVE' },
      { status: 'REVOKED', revokedByUserId: req.user._id, revokedAt: new Date() }
    );

    const assignment = await ScoringAssignment.create({
      matchId: match._id,
      userId: targetUser._id,
      status: 'ACTIVE',
      assignedByUserId: req.user._id,
      note: req.body.note || null,
    });
    invalidateMatchPermissionCache(match._id);

    const io = req.app.get('io');
    await createNotification({
      userId: targetUser._id,
      type: 'SCORER_ASSIGNED',
      title: 'Scorer Assignment',
      message: `You have been assigned to score Match #${match.matchNumber}.`,
      link: `/scorer/matches/${match._id}`,
      io,
    });

    await recordActivity({
      actorUserId: req.user._id,
      tournamentId: match.tournamentId,
      matchId: match._id,
      entityType: 'ScoringAssignment',
      entityId: assignment._id,
      action: 'SCORER_ASSIGNED',
      summary: `Assigned @${targetUser.username} as scorer`,
      after: { userId: String(targetUser._id), username: targetUser.username },
    });

    res.status(201).json({
      success: true,
      data: {
        assignment: { ...assignment.toObject(), user: serializePublicUser(targetUser) },
      },
    });
  })
);

router.delete(
  '/:matchId/scorer-assignments/:assignmentId',
  authenticate,
  requireMotmAdmin('matchId'),
  asyncHandler(async (req, res) => {
    const match = await Match.findById(req.params.matchId).lean();
    const assignment = await ScoringAssignment.findOneAndUpdate(
      { _id: req.params.assignmentId, matchId: req.params.matchId, status: 'ACTIVE' },
      { status: 'REVOKED', revokedByUserId: req.user._id, revokedAt: new Date() },
      { new: true }
    );
    if (!assignment) throw new NotFoundError('Active scorer assignment not found');
    invalidateMatchPermissionCache(req.params.matchId);

    const io = req.app.get('io');
    await createNotification({
      userId: assignment.userId,
      type: 'SCORER_REVOKED',
      title: 'Scorer Assignment Revoked',
      message: `Your scorer assignment for Match #${match?.matchNumber || ''} has been revoked.`,
      link: '/scorer',
      io,
    });

    await recordActivity({
      actorUserId: req.user._id,
      tournamentId: match?.tournamentId || null,
      matchId: req.params.matchId,
      entityType: 'ScoringAssignment',
      entityId: assignment._id,
      action: 'SCORER_REVOKED',
      summary: 'Revoked active scorer assignment',
    });

    res.json({ success: true, data: { assignment } });
  })
);

// --- Match Admin Assignments ---
router.get(
  '/:matchId/admin-assignments',
  authenticate,
  requireMotmAdmin('matchId'),
  asyncHandler(async (req, res) => {
    const assignments = await MatchAdminAssignment.find({ matchId: req.params.matchId })
      .sort({ createdAt: -1 })
      .populate('userId', 'name username avatarUrl')
      .lean();
    res.json({ success: true, data: { assignments } });
  })
);

router.post(
  '/:matchId/admin-assignments',
  authenticate,
  requireMotmAdmin('matchId'),
  validate(assignMatchAdminSchema),
  asyncHandler(async (req, res) => {
    const match = await Match.findById(req.params.matchId).lean();
    if (!match) throw new NotFoundError('Match not found');
    const assignment = await MatchAdminAssignment.create({
      matchId: match._id,
      userId: req.body.userId,
      permissions: req.body.permissions || ['MANAGE_MATCH_PLAYERS', 'MANAGE_PLAYING_XI'],
      assignedByUserId: req.user._id,
    });
    invalidateMatchPermissionCache(match._id);
    await recordActivity({
      actorUserId: req.user._id,
      tournamentId: match.tournamentId,
      matchId: match._id,
      entityType: 'MatchAdminAssignment',
      entityId: assignment._id,
      action: 'MATCH_ADMIN_ASSIGNED',
      summary: 'Assigned match-scoped administrator',
    });
    res.status(201).json({ success: true, data: { assignment } });
  })
);

router.delete(
  '/:matchId/admin-assignments/:assignmentId',
  authenticate,
  requireMotmAdmin('matchId'),
  asyncHandler(async (req, res) => {
    const assignment = await MatchAdminAssignment.findOneAndUpdate(
      { _id: req.params.assignmentId, matchId: req.params.matchId, status: 'ACTIVE' },
      { status: 'REVOKED', revokedByUserId: req.user._id, revokedAt: new Date() },
      { new: true }
    );
    if (!assignment) throw new NotFoundError('Active match admin assignment not found');
    invalidateMatchPermissionCache(req.params.matchId);
    res.json({ success: true, data: { assignment } });
  })
);

// --- Innings & Scoring ---
router.post(
  '/:matchId/innings',
  authenticate,
  requireMatchScorer('matchId'),
  validate(startInningsSchema),
  asyncHandler(async (req, res) => {
    const match = await Match.findById(req.params.matchId);
    if (!match) throw new NotFoundError('Match not found');
    if (match.status === 'COMPLETED' || match.status === 'ABANDONED') {
      throw new BadRequestError('Cannot start an innings on a completed or abandoned match.');
    }

    const existing = await Innings.findOne({ matchId: match._id, inningsNumber: req.body.inningsNumber });
    if (existing) throw new BadRequestError(`Innings ${req.body.inningsNumber} already exists.`);

    const teamAStr = String(match.teamAId);
    const teamBStr = String(match.teamBId);
    const batStr = String(req.body.battingTeamId);
    const bowlStr = String(req.body.bowlingTeamId);

    if (batStr === bowlStr) {
      throw new BadRequestError('Batting team and bowling team must be different.');
    }
    if (![teamAStr, teamBStr].includes(batStr) || ![teamAStr, teamBStr].includes(bowlStr)) {
      throw new BadRequestError('Both teams must belong to this match.');
    }
    if (req.body.strikerId === req.body.nonStrikerId) {
      throw new BadRequestError('Striker and non-striker must be different players.');
    }

    let targetRuns = null;
    if (req.body.inningsNumber === 2) {
      const inn1 = await Innings.findOne({ matchId: match._id, inningsNumber: 1 });
      if (!inn1) {
        throw new BadRequestError('Innings 1 must be started and completed before starting Innings 2.');
      }
      // If Innings 1 was reopened to inspect but is still at its overs/all-out limit, finalize it cleanly
      const inn1FinishedByRule =
        inn1.legalBalls >= inn1.oversLimit * 6 || inn1.wickets >= (inn1.maxWickets ?? 10);
      if (inn1.status !== 'COMPLETED' && inn1FinishedByRule) {
        inn1.status = 'COMPLETED';
        inn1.completionReason = inn1.wickets >= (inn1.maxWickets ?? 10) ? 'ALL_OUT' : 'OVERS_COMPLETED';
        inn1.completedAt = new Date();
        await inn1.save();
      }
      if (inn1.status !== 'COMPLETED') {
        throw new BadRequestError('Innings 1 is still in progress.');
      }
      if (String(inn1.battingTeamId) === batStr) {
        throw new BadRequestError('The same team cannot bat in both innings. The opposing team must bat in Innings 2.');
      }
      if (String(inn1.bowlingTeamId) === bowlStr) {
        throw new BadRequestError('The same team cannot bowl in both innings.');
      }
      targetRuns = inn1.totalRuns + 1;
    }

    const innings = await Innings.create({
      matchId: match._id,
      inningsNumber: req.body.inningsNumber,
      battingTeamId: req.body.battingTeamId,
      bowlingTeamId: req.body.bowlingTeamId,
      oversLimit: req.body.oversLimit || match.oversPerInnings,
      maxWickets: Math.max(1, (match.playersPerTeam || 11) - 1),
      targetRuns,
      strikerId: req.body.strikerId,
      nonStrikerId: req.body.nonStrikerId,
      bowlerId: req.body.bowlerId,
      status: 'IN_PROGRESS',
    });

    match.currentInningsNumber = innings.inningsNumber;
    match.status = 'LIVE';
    if (targetRuns) match.targetRuns = targetRuns;
    match.summary.battingTeamId = innings.battingTeamId;
    match.summary.bowlingTeamId = innings.bowlingTeamId;
    await match.save();

    res.status(201).json({ success: true, data: { innings, match } });
  })
);

// POST /api/v1/matches/:matchId/innings/reopen-previous
// Allows returning to Innings 1 ONLY when Innings 2 has not started OR has 0 active deliveries.
router.post(
  '/:matchId/innings/reopen-previous',
  authenticate,
  requireMatchScorer('matchId'),
  asyncHandler(async (req, res) => {
    const io = req.app.get('io');
    const result = await reopenPreviousInnings({
      matchId: req.params.matchId,
      actorUserId: req.user._id,
      io,
    });
    res.json({ success: true, data: result });
  })
);

router.post(
  '/:matchId/deliveries',
  authenticate,
  requireMatchScorer('matchId'),
  validate(recordDeliverySchema),
  asyncHandler(async (req, res) => {
    const io = req.app.get('io');
    const result = await recordDeliveryEvent({
      matchId: req.params.matchId,
      input: req.body,
      actorUserId: req.user._id,
      io,
    });
    res.status(result.duplicate ? 200 : 201).json({ success: true, data: result });
  })
);

router.post(
  '/:matchId/deliveries/:deliveryId/undo',
  authenticate,
  requireMatchScorer('matchId'),
  validate(undoDeliverySchema),
  asyncHandler(async (req, res) => {
    const io = req.app.get('io');
    const result = await undoDeliveryEvent({
      matchId: req.params.matchId,
      deliveryId: req.params.deliveryId,
      actorUserId: req.user._id,
      reason: req.body.reason || '',
      io,
    });
    res.json({ success: true, data: result });
  })
);

router.patch(
  '/:matchId/deliveries/:deliveryId',
  authenticate,
  requireMatchScorer('matchId'),
  validate(correctDeliverySchema),
  asyncHandler(async (req, res) => {
    const io = req.app.get('io');
    const result = await correctDeliveryEvent({
      matchId: req.params.matchId,
      deliveryId: req.params.deliveryId,
      updates: req.body,
      actorUserId: req.user._id,
      reason: req.body.reason,
      io,
    });
    res.json({ success: true, data: result });
  })
);

// --- Statistical MVP & Man of the Match ---
// GET /api/v1/matches/:matchId/mvp-leaderboard — ONLY computed after match finishes
router.get(
  '/:matchId/mvp-leaderboard',
  asyncHandler(async (req, res) => {
    const match = await Match.findById(req.params.matchId).select('status').lean();
    if (!match) throw new NotFoundError('Match not found');

    if (match.status !== 'COMPLETED' && match.status !== 'ABANDONED') {
      return res.json({
        success: true,
        data: {
          matchId: String(req.params.matchId),
          status: 'PENDING_COMPLETION',
          formulaVersion: '1.0',
          benchmarks: null,
          topThree: [],
          playerScores: [],
          unavailableReason: 'MVP and Man of the Match are calculated when the match finishes.',
          calculatedAt: null,
        },
      });
    }

    let calc = await MvpCalculation.findOne({ matchId: req.params.matchId, isLatest: true }).lean();
    if (!calc) {
      const resCalc = await recalculateAndPersistMatchMvp(match._id);
      calc = resCalc.calculation;
    }

    res.json({
      success: true,
      data: {
        matchId: String(req.params.matchId),
        status: calc.status,
        formulaVersion: calc.formulaVersion,
        benchmarks: calc.benchmarks,
        topThree: calc.topThree,
        playerScores: calc.playerScores,
        unavailableReason: calc.unavailableReason || null,
        calculatedAt: calc.calculatedAt,
      },
    });
  })
);

// GET /api/v1/matches/:matchId/man-of-the-match (public-safe official award ONLY; NEVER exposes private audit/reason)
router.get(
  '/:matchId/man-of-the-match',
  asyncHandler(async (req, res) => {
    const match = await Match.findById(req.params.matchId).select('status').lean();
    if (!match) throw new NotFoundError('Match not found');
    const award = await ManOfTheMatchAward.findOne({ matchId: match._id }).lean();
    res.json({
      success: true,
      data: {
        matchStatus: match.status,
        award: award ? buildPublicAwardPayload(award) : null,
      },
    });
  })
);

// PUT /api/v1/matches/:matchId/man-of-the-match (authorized tournament/platform admin override)
router.put(
  '/:matchId/man-of-the-match',
  authenticate,
  requireMotmAdmin('matchId'),
  validate(overrideMotmSchema),
  asyncHandler(async (req, res) => {
    const io = req.app.get('io');
    const result = await overrideManOfTheMatch({
      matchId: req.params.matchId,
      newWinnerPlayerId: req.body.playerId,
      reason: req.body.reason,
      actorUserId: req.user._id,
      io,
    });

    await recordActivity({
      actorUserId: req.user._id,
      matchId: req.params.matchId,
      entityType: 'ManOfTheMatchAward',
      entityId: result.award._id,
      action: 'MOTM_OVERRIDDEN',
      summary: `Overrode Man of the Match award`,
      reason: req.body.reason,
    });

    res.json({
      success: true,
      data: {
        award: result.award,
        publicAward: buildPublicAwardPayload(result.award),
        auditEntry: result.auditEntry,
      },
    });
  })
);

// GET /api/v1/matches/:matchId/man-of-the-match/history (admin-only private audit trail)
router.get(
  '/:matchId/man-of-the-match/history',
  authenticate,
  requireMotmAdmin('matchId'),
  asyncHandler(async (req, res) => {
    const [award, history, latestCalc] = await Promise.all([
      ManOfTheMatchAward.findOne({ matchId: req.params.matchId })
        .populate('systemGeneratedWinnerId', 'fullName photoUrl')
        .populate('currentOfficialWinnerId', 'fullName photoUrl')
        .lean(),
      ManOfTheMatchAuditLog.find({ matchId: req.params.matchId })
        .sort({ createdAt: 1 })
        .populate('actorUserId', 'name username')
        .populate('previousOfficialWinnerId', 'fullName')
        .populate('newOfficialWinnerId', 'fullName')
        .populate('originalSystemWinnerId', 'fullName')
        .lean(),
      MvpCalculation.findOne({ matchId: req.params.matchId, isLatest: true }).lean(),
    ]);

    res.json({
      success: true,
      data: {
        award,
        history,
        eligiblePlayers: latestCalc?.playerScores || [],
        formulaVersion: latestCalc?.formulaVersion || '1.0',
      },
    });
  })
);

export default router;
