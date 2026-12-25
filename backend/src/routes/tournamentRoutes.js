import { Router } from 'express';
import {
  Tournament,
  TournamentMember,
  TournamentTeam,
  Team,
  TeamPlayer,
  PlayerProfile,
  PlayerProfileLinkAuditLog,
  Match,
  Delivery,
} from '../models/index.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { authenticate, optionalAuthenticate } from '../middleware/auth.js';
import { requireTournamentAdmin } from '../middleware/authorize.js';
import { validate } from '../middleware/validate.js';
import {
  createTournamentSchema,
  updateTournamentSchema,
  createTeamSchema,
  createPlayerSchema,
  updatePlayerSchema,
  createMatchSchema,
} from '../validators/schemas.js';
import { isTournamentAdmin } from '../services/permissions/permissionService.js';
import { getTournamentPointsTable, aggregatePlayerStats } from '../services/statistics/statsAggregationService.js';
import { recordActivity } from '../services/auditService.js';
import { normalizePhone, isValidNormalizedPhone } from '../utils/phone.js';
import { serializePublicPlayer, serializeAdminPlayer } from '../utils/serializers.js';
import { toSlug, sanitizeRegex } from '../utils/slug.js';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../utils/errors.js';

const router = Router();

// GET /api/v1/tournaments (public sees PUBLIC only; authenticated sees own managed tournaments too)
router.get(
  '/',
  optionalAuthenticate,
  asyncHandler(async (req, res) => {
    const { q, format, status, mine } = req.query;
    const filter = {};

    if (mine === 'true' && req.user) {
      if (req.user.accountType !== 'PLATFORM_ADMIN') {
        const memberships = await TournamentMember.find({ userId: req.user._id, status: 'ACTIVE' }).select('tournamentId').lean();
        filter._id = { $in: memberships.map((m) => m.tournamentId) };
      }
    } else {
      filter.visibility = 'PUBLIC';
    }

    if (format) filter.format = format;
    if (status) filter.status = status;
    if (q) {
      const rx = new RegExp(sanitizeRegex(q), 'i');
      filter.$or = [{ name: rx }, { location: rx }];
    }

    const tournaments = await Tournament.find(filter).sort({ createdAt: -1 }).limit(60).lean();
    res.json({ success: true, data: { tournaments } });
  })
);

// POST /api/v1/tournaments — any authenticated USER can create a tournament and becomes TOURNAMENT_ADMIN of that tournament ONLY
router.post(
  '/',
  authenticate,
  validate(createTournamentSchema),
  asyncHandler(async (req, res) => {
    const baseSlug = toSlug(req.body.name) || 'tournament';
    const uniqueSlug = `${baseSlug}-${Date.now().toString(36).slice(-5)}`;

    const tournament = await Tournament.create({
      ...req.body,
      slug: uniqueSlug,
      startDate: new Date(req.body.startDate),
      endDate: new Date(req.body.endDate),
      createdByUserId: req.user._id,
    });

    await TournamentMember.create({
      tournamentId: tournament._id,
      userId: req.user._id,
      role: 'TOURNAMENT_ADMIN',
      status: 'ACTIVE',
      addedByUserId: req.user._id,
    });

    await recordActivity({
      actorUserId: req.user._id,
      tournamentId: tournament._id,
      entityType: 'Tournament',
      entityId: tournament._id,
      action: 'TOURNAMENT_CREATED',
      summary: `Created tournament "${tournament.name}" (${tournament.format})`,
      after: { name: tournament.name, format: tournament.format, visibility: tournament.visibility },
    });

    res.status(201).json({ success: true, data: { tournament } });
  })
);

// GET /api/v1/tournaments/:idOrSlug
router.get(
  '/:idOrSlug',
  optionalAuthenticate,
  asyncHandler(async (req, res) => {
    const key = req.params.idOrSlug;
    const isId = /^[a-fA-F0-9]{24}$/.test(key);
    const tournament = await Tournament.findOne(isId ? { _id: key } : { slug: key }).lean();
    if (!tournament) throw new NotFoundError('Tournament not found');

    const admin = req.user ? await isTournamentAdmin(req.user, tournament._id) : false;
    if (tournament.visibility === 'PRIVATE' && !admin) {
      throw new ForbiddenError('This tournament is private');
    }

    const [ttRows, matches] = await Promise.all([
      TournamentTeam.find({ tournamentId: tournament._id, status: 'ACTIVE' }).populate('teamId').lean(),
      Match.find({ tournamentId: tournament._id })
        .sort({ scheduledAt: 1 })
        .populate('teamAId', 'name shortName logoUrl primaryColor')
        .populate('teamBId', 'name shortName logoUrl primaryColor')
        .lean(),
    ]);

    res.json({
      success: true,
      data: {
        tournament,
        teams: ttRows.map((r) => ({ ...r.teamId, group: r.group })).filter((t) => t && t._id),
        matches,
        isAdmin: admin,
      },
    });
  })
);

// PATCH /api/v1/tournaments/:tournamentId
router.patch(
  '/:tournamentId',
  authenticate,
  requireTournamentAdmin('tournamentId'),
  validate(updateTournamentSchema),
  asyncHandler(async (req, res) => {
    const updates = { ...req.body };
    if (updates.startDate) updates.startDate = new Date(updates.startDate);
    if (updates.endDate) updates.endDate = new Date(updates.endDate);

    const tournament = await Tournament.findByIdAndUpdate(req.params.tournamentId, updates, { new: true });
    if (!tournament) throw new NotFoundError('Tournament not found');

    await recordActivity({
      actorUserId: req.user._id,
      tournamentId: tournament._id,
      entityType: 'Tournament',
      entityId: tournament._id,
      action: 'TOURNAMENT_UPDATED',
      summary: `Updated tournament "${tournament.name}"`,
      after: updates,
    });

    res.json({ success: true, data: { tournament } });
  })
);

// DELETE /api/v1/tournaments/:tournamentId
router.delete(
  '/:tournamentId',
  authenticate,
  requireTournamentAdmin('tournamentId'),
  asyncHandler(async (req, res) => {
    const tournament = await Tournament.findByIdAndUpdate(req.params.tournamentId, { status: 'ARCHIVED' }, { new: true });
    if (!tournament) throw new NotFoundError('Tournament not found');
    res.json({ success: true, data: { tournament } });
  })
);

// GET /api/v1/tournaments/:tournamentId/teams
router.get(
  '/:tournamentId/teams',
  optionalAuthenticate,
  asyncHandler(async (req, res) => {
    const ttRows = await TournamentTeam.find({ tournamentId: req.params.tournamentId, status: 'ACTIVE' })
      .populate('teamId')
      .lean();
    const teams = await Promise.all(
      ttRows
        .filter((r) => r.teamId)
        .map(async (r) => {
          const squadCount = await TeamPlayer.countDocuments({
            teamId: r.teamId._id,
            tournamentId: req.params.tournamentId,
            isActive: true,
          });
          return { ...r.teamId, group: r.group, squadCount };
        })
    );
    res.json({ success: true, data: { teams } });
  })
);

// POST /api/v1/tournaments/:tournamentId/teams
router.post(
  '/:tournamentId/teams',
  authenticate,
  requireTournamentAdmin('tournamentId'),
  validate(createTeamSchema),
  asyncHandler(async (req, res) => {
    const team = await Team.create({
      name: req.body.name,
      shortName: req.body.shortName,
      logoUrl: req.body.logoUrl || null,
      primaryColor: req.body.primaryColor || '#0F2544',
      city: req.body.city || null,
      description: req.body.description || null,
      createdByUserId: req.user._id,
    });

    await TournamentTeam.create({
      tournamentId: req.params.tournamentId,
      teamId: team._id,
      group: req.body.group || null,
      addedByUserId: req.user._id,
    });

    await recordActivity({
      actorUserId: req.user._id,
      tournamentId: req.params.tournamentId,
      entityType: 'Team',
      entityId: team._id,
      action: 'TEAM_CREATED',
      summary: `Created team "${team.name}" (${team.shortName})`,
    });

    res.status(201).json({ success: true, data: { team } });
  })
);

// DELETE /api/v1/tournaments/:tournamentId/teams/:teamId
router.delete(
  '/:tournamentId/teams/:teamId',
  authenticate,
  requireTournamentAdmin('tournamentId'),
  asyncHandler(async (req, res) => {
    const { tournamentId, teamId } = req.params;
    const tt = await TournamentTeam.findOne({ tournamentId, teamId, status: 'ACTIVE' }).lean();
    if (!tt) throw new NotFoundError('Team is not part of this tournament.');

    const matchUsingTeam = await Match.findOne({
      tournamentId,
      $or: [{ teamAId: teamId }, { teamBId: teamId }],
    }).lean();
    if (matchUsingTeam) {
      throw new ConflictError(
        'Cannot delete this team because it is already included in a match in this tournament. Remove or reschedule those matches first.'
      );
    }

    const team = await Team.findById(teamId).lean();
    await TeamPlayer.deleteMany({ tournamentId, teamId });
    await TournamentTeam.deleteOne({ _id: tt._id });

    // Remove orphan Team document if not participating in any other tournament or match
    const [otherTourneys, otherMatches] = await Promise.all([
      TournamentTeam.countDocuments({ teamId }),
      Match.countDocuments({ $or: [{ teamAId: teamId }, { teamBId: teamId }] }),
    ]);
    if (otherTourneys === 0 && otherMatches === 0) {
      await Team.deleteOne({ _id: teamId });
    }

    await recordActivity({
      actorUserId: req.user._id,
      tournamentId,
      entityType: 'Team',
      entityId: teamId,
      action: 'TEAM_REMOVED',
      summary: `Removed team "${team?.name || teamId}" from tournament`,
    });

    res.json({ success: true, data: { message: 'Team removed successfully.', teamId } });
  })
);

// GET /api/v1/tournaments/:tournamentId/players (public omits private phone/email; admin gets full profile + unassigned players)
router.get(
  '/:tournamentId/players',
  optionalAuthenticate,
  asyncHandler(async (req, res) => {
    const admin = req.user ? await isTournamentAdmin(req.user, req.params.tournamentId) : false;
    const { teamId } = req.query;

    const tpFilter = { tournamentId: req.params.tournamentId, isActive: true };
    if (teamId) tpFilter.teamId = teamId;

    const memberships = await TeamPlayer.find(tpFilter)
      .populate('playerId')
      .populate('teamId', 'name shortName')
      .lean();

    const assignedPlayerIds = new Set();
    const players = memberships
      .filter((m) => m.playerId)
      .map((m) => {
        assignedPlayerIds.add(String(m.playerId._id));
        return {
          ...(admin ? serializeAdminPlayer(m.playerId) : serializePublicPlayer(m.playerId)),
          team: m.teamId ? { _id: m.teamId._id, name: m.teamId.name, shortName: m.teamId.shortName } : null,
        };
      });

    // Include players created in this tournament who are not currently assigned to any team (admin view, no teamId filter)
    if (admin && !teamId) {
      const unassigned = await PlayerProfile.find({
        createdByTournamentId: req.params.tournamentId,
        _id: { $nin: [...assignedPlayerIds] },
      }).lean();
      for (const up of unassigned) {
        players.push({
          ...serializeAdminPlayer(up),
          team: null,
        });
      }
    }

    res.json({ success: true, data: { players } });
  })
);

// POST /api/v1/tournaments/:tournamentId/teams/:teamId/players (assign existing player to team)
router.post(
  '/:tournamentId/teams/:teamId/players',
  authenticate,
  requireTournamentAdmin('tournamentId'),
  asyncHandler(async (req, res) => {
    const { tournamentId, teamId } = req.params;
    const { playerId } = req.body || {};
    if (!playerId) throw new BadRequestError('playerId is required.');

    const [profile, team] = await Promise.all([
      PlayerProfile.findById(playerId).lean(),
      Team.findById(teamId).lean(),
    ]);
    if (!profile) throw new NotFoundError('Player profile not found.');
    if (!team) throw new NotFoundError('Team not found.');

    await TeamPlayer.findOneAndUpdate(
      { tournamentId, teamId, playerId },
      { tournamentId, teamId, playerId, isActive: true, leftAt: null, addedByUserId: req.user._id },
      { upsert: true, new: true }
    );

    await recordActivity({
      actorUserId: req.user._id,
      tournamentId,
      entityType: 'TeamPlayer',
      entityId: profile._id,
      action: 'PLAYER_ASSIGNED_TO_TEAM',
      summary: `Assigned "${profile.fullName}" to team "${team.name}"`,
    });

    res.status(201).json({ success: true, data: { message: 'Player assigned to team.' } });
  })
);

// DELETE /api/v1/tournaments/:tournamentId/teams/:teamId/players/:playerId (remove player from team, keeping PlayerProfile)
router.delete(
  '/:tournamentId/teams/:teamId/players/:playerId',
  authenticate,
  requireTournamentAdmin('tournamentId'),
  asyncHandler(async (req, res) => {
    const { tournamentId, teamId, playerId } = req.params;
    const membership = await TeamPlayer.findOne({ tournamentId, teamId, playerId, isActive: true }).lean();
    if (!membership) throw new NotFoundError('Player is not assigned to this team in this tournament.');

    const teamMatches = await Match.find({
      tournamentId,
      $or: [{ teamAId: teamId }, { teamBId: teamId }],
    })
      .select('_id teamAId teamBId playingXiTeamA playingXiTeamB')
      .lean();

    const inXiForTeam = teamMatches.find((m) => {
      const xi = String(m.teamAId) === String(teamId) ? m.playingXiTeamA : m.playingXiTeamB;
      return (xi || []).some((p) => String(p.playerId) === String(playerId));
    });
    if (inXiForTeam) {
      throw new ConflictError(
        'Cannot remove this player from the team because they are listed in a match Playing XI for this team.'
      );
    }

    await TeamPlayer.deleteOne({ _id: membership._id });

    const [profile, team] = await Promise.all([
      PlayerProfile.findById(playerId).select('fullName').lean(),
      Team.findById(teamId).select('name').lean(),
    ]);

    await recordActivity({
      actorUserId: req.user._id,
      tournamentId,
      entityType: 'TeamPlayer',
      entityId: membership._id,
      action: 'PLAYER_REMOVED_FROM_TEAM',
      summary: `Removed "${profile?.fullName || playerId}" from team "${team?.name || teamId}"`,
    });

    res.json({ success: true, data: { message: 'Player removed from team. Profile remains in the tournament.' } });
  })
);

// POST /api/v1/tournaments/:tournamentId/players (admin-only; fullName & normalized phone required)
router.post(
  '/:tournamentId/players',
  authenticate,
  requireTournamentAdmin('tournamentId'),
  validate(createPlayerSchema),
  asyncHandler(async (req, res) => {
    const normalizedPhone = normalizePhone(req.body.phone);
    if (!isValidNormalizedPhone(normalizedPhone)) {
      throw new BadRequestError('Please enter a valid mobile number (e.g. +919876543210).');
    }

    // Check duplicate candidates on same normalized phone (NON-unique; warn, do not silently block or auto-link)
    const possibleDuplicates = await PlayerProfile.countDocuments({
      normalizedPhone,
      createdByTournamentId: req.params.tournamentId,
    });

    const profile = await PlayerProfile.create({
      fullName: req.body.fullName,
      phone: req.body.phone,
      normalizedPhone,
      email: req.body.email || null,
      playingRole: req.body.playingRole || null,
      jerseyNumber: req.body.jerseyNumber ?? null,
      battingStyle: req.body.battingStyle || null,
      bowlingStyle: req.body.bowlingStyle || null,
      photoUrl: req.body.photoUrl || null,
      dateOfBirth: req.body.dateOfBirth ? new Date(req.body.dateOfBirth) : null,
      userId: null, // Always separate from login account until verified claim flow
      profileStatus: 'UNCLAIMED',
      createdByUserId: req.user._id,
      createdByTournamentId: req.params.tournamentId,
    });

    if (req.body.teamId) {
      await TeamPlayer.create({
        teamId: req.body.teamId,
        playerId: profile._id,
        tournamentId: req.params.tournamentId,
        jerseyNumber: profile.jerseyNumber,
        addedByUserId: req.user._id,
      });
    }

    await PlayerProfileLinkAuditLog.create({
      playerProfileId: profile._id,
      action: 'PROFILE_CREATED',
      actorUserId: req.user._id,
      note: `Created by tournament admin within tournament ${req.params.tournamentId}`,
    });

    await recordActivity({
      actorUserId: req.user._id,
      tournamentId: req.params.tournamentId,
      entityType: 'PlayerProfile',
      entityId: profile._id,
      action: 'PLAYER_CREATED',
      summary: `Created player profile "${profile.fullName}"`,
    });

    res.status(201).json({
      success: true,
      data: {
        player: serializeAdminPlayer(profile),
        possibleDuplicates,
      },
    });
  })
);

// PATCH /api/v1/tournaments/:tournamentId/players/:playerId
router.patch(
  '/:tournamentId/players/:playerId',
  authenticate,
  requireTournamentAdmin('tournamentId'),
  validate(updatePlayerSchema),
  asyncHandler(async (req, res) => {
    const profile = await PlayerProfile.findById(req.params.playerId);
    if (!profile) throw new NotFoundError('Player profile not found');

    if (req.body.fullName !== undefined) profile.fullName = req.body.fullName;
    if (req.body.phone !== undefined) {
      const normalized = normalizePhone(req.body.phone);
      if (!isValidNormalizedPhone(normalized)) {
        throw new BadRequestError('Please enter a valid mobile number (e.g. +919876543210).');
      }
      profile.phone = req.body.phone;
      profile.normalizedPhone = normalized;
      profile.phoneVerified = false;
    }
    if (req.body.email !== undefined) profile.email = req.body.email || null;
    if (req.body.playingRole !== undefined) profile.playingRole = req.body.playingRole;
    if (req.body.jerseyNumber !== undefined) profile.jerseyNumber = req.body.jerseyNumber;
    if (req.body.battingStyle !== undefined) profile.battingStyle = req.body.battingStyle;
    if (req.body.bowlingStyle !== undefined) profile.bowlingStyle = req.body.bowlingStyle;
    await profile.save();

    res.json({ success: true, data: { player: serializeAdminPlayer(profile) } });
  })
);

// DELETE /api/v1/tournaments/:tournamentId/players/:playerId
router.delete(
  '/:tournamentId/players/:playerId',
  authenticate,
  requireTournamentAdmin('tournamentId'),
  asyncHandler(async (req, res) => {
    const { tournamentId, playerId } = req.params;
    const profile = await PlayerProfile.findById(playerId).lean();
    if (!profile) throw new NotFoundError('Player profile not found.');

    const matchIds = (await Match.find({ tournamentId }).select('_id').lean()).map((m) => m._id);
    if (matchIds.length > 0) {
      const inXi = await Match.findOne({
        _id: { $in: matchIds },
        $or: [
          { 'playingXiTeamA.playerId': playerId },
          { 'playingXiTeamB.playerId': playerId },
        ],
      }).lean();
      if (inXi) {
        throw new ConflictError(
          'Cannot delete this player because they are listed in a match Playing XI in this tournament.'
        );
      }

      const inDelivery = await Delivery.findOne({
        matchId: { $in: matchIds },
        $or: [
          { strikerId: playerId },
          { nonStrikerId: playerId },
          { bowlerId: playerId },
          { 'wicket.dismissedPlayerId': playerId },
          { 'wicket.fielderId': playerId },
          { 'wicket.assistingFielderId': playerId },
        ],
      }).lean();
      if (inDelivery) {
        throw new ConflictError(
          'Cannot delete this player because they have recorded match statistics in this tournament.'
        );
      }
    }

    await TeamPlayer.deleteMany({ tournamentId, playerId });

    // Only delete the underlying PlayerProfile if created here, UNCLAIMED, and unused elsewhere
    if (
      String(profile.createdByTournamentId) === String(tournamentId) &&
      !profile.userId &&
      profile.profileStatus === 'UNCLAIMED'
    ) {
      const remainingMemberships = await TeamPlayer.countDocuments({ playerId });
      const usedInOtherMatches = await Match.countDocuments({
        $or: [
          { 'playingXiTeamA.playerId': playerId },
          { 'playingXiTeamB.playerId': playerId },
        ],
      });
      if (remainingMemberships === 0 && usedInOtherMatches === 0) {
        await PlayerProfile.deleteOne({ _id: playerId });
      }
    }

    await recordActivity({
      actorUserId: req.user._id,
      tournamentId,
      entityType: 'PlayerProfile',
      entityId: playerId,
      action: 'PLAYER_REMOVED',
      summary: `Removed player "${profile.fullName}" from tournament`,
    });

    res.json({ success: true, data: { message: 'Player removed successfully.', playerId } });
  })
);

// POST /api/v1/tournaments/:tournamentId/matches
router.post(
  '/:tournamentId/matches',
  authenticate,
  requireTournamentAdmin('tournamentId'),
  validate(createMatchSchema),
  asyncHandler(async (req, res) => {
    const tournament = await Tournament.findById(req.params.tournamentId).lean();
    if (!tournament) throw new NotFoundError('Tournament not found');
    if (req.body.teamAId === req.body.teamBId) {
      throw new BadRequestError('A match must be scheduled between two different teams.');
    }

    const participating = await TournamentTeam.find({
      tournamentId: tournament._id,
      teamId: { $in: [req.body.teamAId, req.body.teamBId] },
      status: 'ACTIVE',
    }).lean();
    if (participating.length < 2) {
      throw new BadRequestError('Both teams must belong to this tournament before scheduling a match.');
    }

    const count = await Match.countDocuments({ tournamentId: tournament._id });
    const match = await Match.create({
      tournamentId: tournament._id,
      matchNumber: req.body.matchNumber || count + 1,
      title: req.body.title || `Match ${count + 1}`,
      teamAId: req.body.teamAId,
      teamBId: req.body.teamBId,
      venue: req.body.venue || tournament.location || '',
      scheduledAt: new Date(req.body.scheduledAt),
      format: req.body.format || tournament.format,
      oversPerInnings: req.body.oversPerInnings || tournament.oversPerInnings,
      maxOversPerBowler: req.body.maxOversPerBowler || tournament.maxOversPerBowler,
      playersPerTeam: req.body.playersPerTeam || tournament.playersPerTeam,
      rules: tournament.customRules || {},
      createdByUserId: req.user._id,
    });

    await recordActivity({
      actorUserId: req.user._id,
      tournamentId: tournament._id,
      matchId: match._id,
      entityType: 'Match',
      entityId: match._id,
      action: 'MATCH_SCHEDULED',
      summary: `Scheduled Match #${match.matchNumber}`,
    });

    const populated = await Match.findById(match._id)
      .populate('teamAId', 'name shortName logoUrl')
      .populate('teamBId', 'name shortName logoUrl')
      .lean();

    res.status(201).json({ success: true, data: { match: populated } });
  })
);

// GET /api/v1/tournaments/:tournamentId/matches
router.get(
  '/:tournamentId/matches',
  asyncHandler(async (req, res) => {
    const matches = await Match.find({ tournamentId: req.params.tournamentId })
      .sort({ scheduledAt: 1 })
      .populate('teamAId', 'name shortName logoUrl primaryColor')
      .populate('teamBId', 'name shortName logoUrl primaryColor')
      .lean();
    res.json({ success: true, data: { matches } });
  })
);

// GET /api/v1/tournaments/:tournamentId/points-table
router.get(
  '/:tournamentId/points-table',
  asyncHandler(async (req, res) => {
    const tournament = await Tournament.findById(req.params.tournamentId).lean();
    if (!tournament) throw new NotFoundError('Tournament not found');
    const table = await getTournamentPointsTable(tournament);
    res.json({
      success: true,
      data: {
        pointsTable: table,
        pointsSystem: tournament.pointsSystem,
        tieBreakRules: tournament.tieBreakRules,
        calculationVersion: '1.0',
        lastUpdatedAt: new Date().toISOString(),
      },
    });
  })
);

// GET /api/v1/tournaments/:tournamentId/leaderboards
router.get(
  '/:tournamentId/leaderboards',
  asyncHandler(async (req, res) => {
    const matches = await Match.find({ tournamentId: req.params.tournamentId }).select('_id').lean();
    const stats = await aggregatePlayerStats({ matchIds: matches.map((m) => m._id) });

    const batting = [...stats]
      .filter((s) => s.balls > 0)
      .sort(
        (a, b) =>
          b.runs - a.runs ||
          b.strikeRate - a.strikeRate ||
          (b.fours + b.sixes) - (a.fours + a.sixes) ||
          a.fullName.localeCompare(b.fullName)
      )
      .map((s, idx) => ({ rank: idx + 1, ...s }));

    const bowling = [...stats]
      .filter((s) => s.bowlingBalls > 0 || s.wickets > 0)
      .sort(
        (a, b) =>
          b.wickets - a.wickets ||
          a.economy - b.economy ||
          b.maidens - a.maidens ||
          a.fullName.localeCompare(b.fullName)
      )
      .map((s, idx) => ({ rank: idx + 1, ...s }));

    const fielding = [...stats]
      .filter((s) => s.totalFieldingDismissals > 0)
      .sort(
        (a, b) =>
          b.totalFieldingDismissals - a.totalFieldingDismissals ||
          b.catches - a.catches ||
          b.runOuts - a.runOuts ||
          b.stumpings - a.stumpings ||
          a.fullName.localeCompare(b.fullName)
      )
      .map((s, idx) => ({ rank: idx + 1, ...s }));

    res.json({
      success: true,
      data: {
        batting,
        bowling,
        fielding,
        thresholds: { minBallsForStrikeRate: 10, minOversForEconomy: 1 },
      },
    });
  })
);

export default router;
