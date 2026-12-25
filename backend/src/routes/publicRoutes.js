import { Router } from 'express';
import {
  Tournament,
  TournamentMember,
  Team,
  TeamPlayer,
  PlayerProfile,
  Match,
  ScoringAssignment,
  ActivityLog,
} from '../models/index.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { authenticate, optionalAuthenticate } from '../middleware/auth.js';
import { isTournamentAdmin } from '../services/permissions/permissionService.js';
import { aggregatePlayerStats } from '../services/statistics/statsAggregationService.js';
import { serializePublicPlayer } from '../utils/serializers.js';
import { NotFoundError } from '../utils/errors.js';
import { sanitizeRegex } from '../utils/slug.js';

const router = Router();

// GET /api/v1/players/:playerId (public profile — NEVER exposes phone/normalizedPhone/email)
router.get(
  '/players/:playerId',
  asyncHandler(async (req, res) => {
    const player = await PlayerProfile.findById(req.params.playerId).lean();
    if (!player) throw new NotFoundError('Player profile not found');

    const [memberships, aggregated] = await Promise.all([
      TeamPlayer.find({ playerId: player._id, isActive: true })
        .populate('teamId', 'name shortName logoUrl')
        .populate('tournamentId', 'name slug format status')
        .lean(),
      aggregatePlayerStats({ playerId: player._id }),
    ]);

    res.json({
      success: true,
      data: {
        player: serializePublicPlayer(player),
        teams: memberships.map((m) => ({
          team: m.teamId,
          tournament: m.tournamentId,
        })),
        stats: aggregated[0] || null,
      },
    });
  })
);

// GET /api/v1/teams/:teamId (public team profile + squad; includes scoped canManage flag for admins)
router.get(
  '/teams/:teamId',
  optionalAuthenticate,
  asyncHandler(async (req, res) => {
    const team = await Team.findById(req.params.teamId).lean();
    if (!team) throw new NotFoundError('Team not found');

    const [squadRows, matches] = await Promise.all([
      TeamPlayer.find({ teamId: team._id, isActive: true }).populate('playerId').lean(),
      Match.find({ $or: [{ teamAId: team._id }, { teamBId: team._id }] })
        .sort({ scheduledAt: -1 })
        .limit(20)
        .populate('teamAId', 'name shortName logoUrl')
        .populate('teamBId', 'name shortName logoUrl')
        .populate('tournamentId', 'name slug format')
        .lean(),
    ]);

    const tournamentIds = [
      ...new Set(squadRows.map((r) => (r.tournamentId ? String(r.tournamentId) : null)).filter(Boolean)),
    ];
    let manageableTournamentIds = [];
    if (req.user && tournamentIds.length > 0) {
      const checks = await Promise.all(
        tournamentIds.map(async (tid) => ((await isTournamentAdmin(req.user, tid)) ? tid : null))
      );
      manageableTournamentIds = checks.filter(Boolean);
    }

    const manageableSet = new Set(manageableTournamentIds);

    res.json({
      success: true,
      data: {
        team,
        squad: squadRows
          .filter((r) => r.playerId)
          .map((r) => ({
            ...serializePublicPlayer(r.playerId),
            tournamentId: r.tournamentId ? String(r.tournamentId) : null,
            canManage: r.tournamentId ? manageableSet.has(String(r.tournamentId)) : false,
          })),
        canManage: manageableTournamentIds.length > 0,
        manageableTournamentIds,
        matches,
      },
    });
  })
);

// GET /api/v1/rankings (documented transparent statistical ranking)
router.get(
  '/rankings',
  asyncHandler(async (req, res) => {
    const category = req.query.category || 'batting';
    const matchFilter = {};
    if (req.query.format) matchFilter.format = req.query.format;
    const matches = await Match.find(matchFilter).select('_id').lean();
    const allStats = await aggregatePlayerStats({ matchIds: matches.map((m) => m._id) });

    let ranked = [];
    if (category === 'bowling') {
      ranked = allStats
        .filter((s) => s.bowlingBalls > 0 || s.wickets > 0)
        .map((s) => ({ ...s, rating: Number((s.wickets * 25 + Math.max(0, 10 - s.economy) * 5).toFixed(1)) }))
        .sort((a, b) => b.rating - a.rating);
    } else if (category === 'all-round') {
      ranked = allStats
        .map((s) => ({ ...s, rating: Number((s.runs * 0.5 + s.wickets * 20 + s.totalFieldingDismissals * 6).toFixed(1)) }))
        .sort((a, b) => b.rating - a.rating);
    } else {
      ranked = allStats
        .filter((s) => s.balls > 0)
        .map((s) => ({ ...s, rating: Number((s.runs + s.strikeRate * 0.25 + s.fours * 2 + s.sixes * 4).toFixed(1)) }))
        .sort((a, b) => b.rating - a.rating);
    }

    res.json({
      success: true,
      data: {
        category,
        methodology: 'Transparent statistical rating derived strictly from recorded match deliveries (Batting: runs + 0.25*SR + 2*4s + 4*6s; Bowling: 25*wickets + 5*max(0, 10-econ); All-round: 0.5*runs + 20*wickets + 6*fielding).',
        rankings: ranked.map((r, i) => ({ rank: i + 1, ...r })),
      },
    });
  })
);

// GET /api/v1/search?q=...
router.get(
  '/search',
  asyncHandler(async (req, res) => {
    const q = String(req.query.q || '').trim();
    if (!q) return res.json({ success: true, data: { tournaments: [], teams: [], players: [] } });
    const rx = new RegExp(sanitizeRegex(q), 'i');

    const [tournaments, teams, players] = await Promise.all([
      Tournament.find({ visibility: 'PUBLIC', $or: [{ name: rx }, { location: rx }] }).limit(10).lean(),
      Team.find({ $or: [{ name: rx }, { shortName: rx }] }).limit(10).lean(),
      PlayerProfile.find({ fullName: rx }).limit(10).lean(),
    ]);

    res.json({
      success: true,
      data: {
        tournaments,
        teams,
        players: players.map(serializePublicPlayer),
      },
    });
  })
);

// GET /api/v1/scorer/matches — assigned matches for authenticated scorer
router.get(
  '/scorer/matches',
  authenticate,
  asyncHandler(async (req, res) => {
    const assignments = await ScoringAssignment.find({ userId: req.user._id, status: 'ACTIVE' }).lean();
    const matchIds = assignments.map((a) => a.matchId);
    const matches = await Match.find({ _id: { $in: matchIds } })
      .sort({ status: 1, scheduledAt: 1 })
      .populate('teamAId', 'name shortName logoUrl primaryColor')
      .populate('teamBId', 'name shortName logoUrl primaryColor')
      .populate('tournamentId', 'name slug format')
      .lean();
    res.json({ success: true, data: { matches } });
  })
);

// GET /api/v1/activity — tournament-admin / platform-admin audit trail
router.get(
  '/activity',
  authenticate,
  asyncHandler(async (req, res) => {
    const filter = {};
    if (req.user.accountType !== 'PLATFORM_ADMIN') {
      const memberships = await TournamentMember.find({ userId: req.user._id, status: 'ACTIVE' }).select('tournamentId').lean();
      const allowedIds = memberships.map((m) => m.tournamentId);
      filter.tournamentId = { $in: allowedIds };
    }
    if (req.query.tournamentId) filter.tournamentId = req.query.tournamentId;
    if (req.query.matchId) filter.matchId = req.query.matchId;

    const logs = await ActivityLog.find(filter)
      .sort({ createdAt: -1 })
      .limit(100)
      .populate('actorUserId', 'name username')
      .lean();

    res.json({ success: true, data: { logs } });
  })
);

export default router;
