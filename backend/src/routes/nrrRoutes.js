import { Router } from 'express';
import { z } from 'zod';
import { Tournament, Match, Innings, Team, TournamentTeam } from '../models/index.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { authenticate, optionalAuthenticate } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { isTournamentAdmin } from '../services/permissions/permissionService.js';
import { getTournamentPointsTable } from '../services/statistics/statsAggregationService.js';
import { computeManualMatchNrr, NRR_CALCULATION_VERSION } from '../services/statistics/netRunRateService.js';
import { simulateHypotheticalMatch } from '../services/statistics/tournamentRankingSimulationService.js';
import {
  predictChaseScenarios,
  predictBattingFirstScenarios,
} from '../services/statistics/nrrPredictionService.js';
import { ForbiddenError, NotFoundError } from '../utils/errors.js';

const router = Router();
const objectId = z.string().regex(/^[a-fA-F0-9]{24}$/, 'Invalid ID format');

const manualNrrSchema = z.object({
  tournamentId: objectId.optional().nullable(),
  teamId: objectId.optional().nullable(),
  opponentTeamId: objectId.optional().nullable(),
  existingRunsScored: z.coerce.number().min(0).default(0),
  existingBallsFaced: z.coerce.number().int().min(0).default(0),
  existingRunsConceded: z.coerce.number().min(0).default(0),
  existingBallsBowled: z.coerce.number().int().min(0).default(0),
  quotaOvers: z.coerce.number().positive().max(100).default(20),
  teamRunsScored: z.coerce.number().min(0),
  teamBallsFaced: z.coerce.number().int().min(0),
  teamAllOut: z.boolean().default(false),
  teamRevisedQuotaOvers: z.coerce.number().positive().max(100).nullable().optional(),
  opponentRunsScored: z.coerce.number().min(0),
  opponentBallsFaced: z.coerce.number().int().min(0),
  opponentAllOut: z.boolean().default(false),
  opponentRevisedQuotaOvers: z.coerce.number().positive().max(100).nullable().optional(),
  outcome: z.enum(['AUTO', 'TEAM_WIN', 'OPPONENT_WIN', 'TIE', 'NO_RESULT']).default('AUTO'),
});

const chasePredictionSchema = z.object({
  teamId: objectId,
  opponentTeamId: objectId.nullable().optional(),
  targetRuns: z.coerce.number().int().min(1),
  oversQuota: z.coerce.number().positive().max(100).optional(),
  currentRuns: z.coerce.number().int().min(0).default(0),
  currentLegalBalls: z.coerce.number().int().min(0).default(0),
  opponentFirstInningsAllOut: z.boolean().default(false),
  goalType: z.enum(['IMPROVE_NRR', 'OVERTAKE_NEXT', 'REACH_POSITION', 'OVERTAKE_TEAM']).default('OVERTAKE_NEXT'),
  targetPosition: z.coerce.number().int().min(1).default(1),
  targetTeamId: objectId.nullable().optional(),
});

const battingFirstPredictionSchema = z.object({
  teamId: objectId,
  opponentTeamId: objectId.nullable().optional(),
  oversQuota: z.coerce.number().positive().max(100).optional(),
  firstInningsScore: z.coerce.number().int().min(1),
  teamAllOut: z.boolean().default(false),
  opponentAllOut: z.boolean().default(false),
  goalType: z.enum(['IMPROVE_NRR', 'OVERTAKE_NEXT', 'REACH_POSITION', 'OVERTAKE_TEAM']).default('OVERTAKE_NEXT'),
  targetPosition: z.coerce.number().int().min(1).default(1),
  targetTeamId: objectId.nullable().optional(),
});

const simulateRankingSchema = z.object({
  teamId: objectId,
  opponentTeamId: objectId.nullable().optional(),
  teamRunsScored: z.coerce.number().min(0),
  teamBallsFaced: z.coerce.number().int().min(0),
  teamAllOut: z.boolean().default(false),
  teamQuotaOvers: z.coerce.number().positive().max(100).optional(),
  opponentRunsScored: z.coerce.number().min(0),
  opponentBallsFaced: z.coerce.number().int().min(0),
  opponentAllOut: z.boolean().default(false),
  opponentQuotaOvers: z.coerce.number().positive().max(100).optional(),
  outcome: z.enum(['AUTO', 'TEAM_WIN', 'OPPONENT_WIN', 'TIE', 'NO_RESULT']).default('AUTO'),
});

async function resolveAccessibleTournament(idOrSlug, user) {
  const isId = /^[a-fA-F0-9]{24}$/.test(String(idOrSlug));
  const tournament = await Tournament.findOne(isId ? { _id: idOrSlug } : { slug: idOrSlug }).lean();
  if (!tournament) throw new NotFoundError('Tournament not found');
  if (tournament.visibility === 'PRIVATE') {
    const allowed = user ? await isTournamentAdmin(user, tournament._id) : false;
    if (!allowed) throw new ForbiddenError('This tournament is private.');
  }
  return tournament;
}

// GET /api/v1/tournaments/:idOrSlug/net-run-rate
router.get(
  '/tournaments/:idOrSlug/net-run-rate',
  optionalAuthenticate,
  asyncHandler(async (req, res) => {
    const tournament = await resolveAccessibleTournament(req.params.idOrSlug, req.user);
    const standings = await getTournamentPointsTable(tournament);
    res.json({
      success: true,
      data: {
        tournamentId: String(tournament._id),
        tournamentName: tournament.name,
        format: tournament.format,
        oversPerInnings: tournament.oversPerInnings,
        pointsSystem: tournament.pointsSystem,
        tieBreakRules: tournament.tieBreakRules,
        calculationVersion: NRR_CALCULATION_VERSION,
        lastUpdatedAt: new Date().toISOString(),
        teams: standings,
      },
    });
  })
);

// GET /api/v1/tournaments/:idOrSlug/teams/:teamId — Team tournament detail + match-by-match results
router.get(
  '/tournaments/:idOrSlug/teams/:teamId',
  optionalAuthenticate,
  asyncHandler(async (req, res) => {
    const tournament = await resolveAccessibleTournament(req.params.idOrSlug, req.user);
    const teamId = req.params.teamId;
    const participating = await TournamentTeam.findOne({ tournamentId: tournament._id, teamId }).lean();
    if (!participating) throw new NotFoundError('Team is not participating in this tournament.');

    const [team, standings, matches] = await Promise.all([
      Team.findById(teamId).lean(),
      getTournamentPointsTable(tournament),
      Match.find({
        tournamentId: tournament._id,
        $or: [{ teamAId: teamId }, { teamBId: teamId }],
      })
        .sort({ scheduledAt: -1 })
        .populate('teamAId', 'name shortName logoUrl primaryColor')
        .populate('teamBId', 'name shortName logoUrl primaryColor')
        .lean(),
    ]);

    const standing = standings.find((r) => String(r.teamId) === String(teamId)) || null;
    res.json({
      success: true,
      data: {
        tournament: {
          _id: tournament._id,
          name: tournament.name,
          slug: tournament.slug,
          format: tournament.format,
          oversPerInnings: tournament.oversPerInnings,
          tieBreakRules: tournament.tieBreakRules,
          pointsSystem: tournament.pointsSystem,
        },
        team,
        standing,
        matches,
        calculationVersion: NRR_CALCULATION_VERSION,
        lastUpdatedAt: new Date().toISOString(),
      },
    });
  })
);

// GET /api/v1/tournaments/:idOrSlug/teams/:teamId/net-run-rate
router.get(
  '/tournaments/:idOrSlug/teams/:teamId/net-run-rate',
  optionalAuthenticate,
  asyncHandler(async (req, res) => {
    const tournament = await resolveAccessibleTournament(req.params.idOrSlug, req.user);
    const standings = await getTournamentPointsTable(tournament);
    const row = standings.find((r) => String(r.teamId) === String(req.params.teamId));
    if (!row) throw new NotFoundError('Team not found in this tournament standings.');
    res.json({
      success: true,
      data: {
        tournamentId: String(tournament._id),
        team: row,
        tieBreakRules: tournament.tieBreakRules,
        pointsSystem: tournament.pointsSystem,
        formula: 'NRR = (Aggregate Runs Scored / Aggregate Overs Faced) - (Aggregate Runs Conceded / Aggregate Overs Bowled)',
        calculationVersion: NRR_CALCULATION_VERSION,
        lastUpdatedAt: new Date().toISOString(),
      },
    });
  })
);

// POST /api/v1/net-run-rate/calculate — Manual read-only NRR calculation (+ optional simulated standings)
router.post(
  '/net-run-rate/calculate',
  optionalAuthenticate,
  validate(manualNrrSchema),
  asyncHandler(async (req, res) => {
    const body = req.body;
    let existing = {
      runsScored: body.existingRunsScored,
      ballsFacedForNrr: body.existingBallsFaced,
      runsConceded: body.existingRunsConceded,
      ballsBowledForNrr: body.existingBallsBowled,
    };
    let simulation = null;

    if (body.tournamentId && body.teamId) {
      const tournament = await resolveAccessibleTournament(body.tournamentId, req.user);
      const standings = await getTournamentPointsTable(tournament);
      const row = standings.find((r) => String(r.teamId) === String(body.teamId));
      if (!row) throw new NotFoundError('Selected team not found in tournament standings.');
      existing = {
        runsScored: row.runsScored,
        ballsFacedForNrr: row.ballsFacedForNrr,
        runsConceded: row.runsConceded,
        ballsBowledForNrr: row.ballsBowledForNrr,
      };
      simulation = simulateHypotheticalMatch({
        currentStandings: standings,
        teamId: body.teamId,
        opponentTeamId: body.opponentTeamId || null,
        teamRunsScored: body.teamRunsScored,
        teamBallsFaced: body.teamBallsFaced,
        teamAllOut: body.teamAllOut,
        teamQuotaOvers: body.teamRevisedQuotaOvers || body.quotaOvers || tournament.oversPerInnings,
        opponentRunsScored: body.opponentRunsScored,
        opponentBallsFaced: body.opponentBallsFaced,
        opponentAllOut: body.opponentAllOut,
        opponentQuotaOvers: body.opponentRevisedQuotaOvers || body.quotaOvers || tournament.oversPerInnings,
        outcome: body.outcome,
        pointsSystem: tournament.pointsSystem,
        tieBreakRules: tournament.tieBreakRules,
      });
    }

    const calculation = computeManualMatchNrr({
      existing,
      quotaOvers: body.quotaOvers,
      teamRunsScored: body.teamRunsScored,
      teamBallsFaced: body.teamBallsFaced,
      teamAllOut: body.teamAllOut,
      teamRevisedQuotaOvers: body.teamRevisedQuotaOvers,
      opponentRunsScored: body.opponentRunsScored,
      opponentBallsFaced: body.opponentBallsFaced,
      opponentAllOut: body.opponentAllOut,
      opponentRevisedQuotaOvers: body.opponentRevisedQuotaOvers,
    });

    res.json({
      success: true,
      data: {
        isSimulation: true,
        calculation,
        simulation,
      },
    });
  })
);

// POST /api/v1/tournaments/:idOrSlug/nrr-prediction/chase
router.post(
  '/tournaments/:idOrSlug/nrr-prediction/chase',
  optionalAuthenticate,
  validate(chasePredictionSchema),
  asyncHandler(async (req, res) => {
    const tournament = await resolveAccessibleTournament(req.params.idOrSlug, req.user);
    const standings = await getTournamentPointsTable(tournament);
    const prediction = predictChaseScenarios({
      currentStandings: standings,
      teamId: req.body.teamId,
      opponentTeamId: req.body.opponentTeamId || null,
      targetRuns: req.body.targetRuns,
      oversQuota: req.body.oversQuota || tournament.oversPerInnings,
      currentRuns: req.body.currentRuns,
      currentLegalBalls: req.body.currentLegalBalls,
      opponentFirstInningsAllOut: req.body.opponentFirstInningsAllOut,
      goalType: req.body.goalType,
      targetPosition: req.body.targetPosition,
      targetTeamId: req.body.targetTeamId || null,
      pointsSystem: tournament.pointsSystem,
      tieBreakRules: tournament.tieBreakRules,
    });
    res.json({ success: true, data: { currentStandings: standings, prediction } });
  })
);

// POST /api/v1/tournaments/:idOrSlug/nrr-prediction/batting-first
router.post(
  '/tournaments/:idOrSlug/nrr-prediction/batting-first',
  optionalAuthenticate,
  validate(battingFirstPredictionSchema),
  asyncHandler(async (req, res) => {
    const tournament = await resolveAccessibleTournament(req.params.idOrSlug, req.user);
    const standings = await getTournamentPointsTable(tournament);
    const prediction = predictBattingFirstScenarios({
      currentStandings: standings,
      teamId: req.body.teamId,
      opponentTeamId: req.body.opponentTeamId || null,
      oversQuota: req.body.oversQuota || tournament.oversPerInnings,
      firstInningsScore: req.body.firstInningsScore,
      teamAllOut: req.body.teamAllOut,
      opponentAllOut: req.body.opponentAllOut,
      goalType: req.body.goalType,
      targetPosition: req.body.targetPosition,
      targetTeamId: req.body.targetTeamId || null,
      pointsSystem: tournament.pointsSystem,
      tieBreakRules: tournament.tieBreakRules,
    });
    res.json({ success: true, data: { currentStandings: standings, prediction } });
  })
);

// POST /api/v1/tournaments/:idOrSlug/nrr-prediction/simulate-ranking
router.post(
  '/tournaments/:idOrSlug/nrr-prediction/simulate-ranking',
  optionalAuthenticate,
  validate(simulateRankingSchema),
  asyncHandler(async (req, res) => {
    const tournament = await resolveAccessibleTournament(req.params.idOrSlug, req.user);
    const standings = await getTournamentPointsTable(tournament);
    const simulation = simulateHypotheticalMatch({
      currentStandings: standings,
      teamId: req.body.teamId,
      opponentTeamId: req.body.opponentTeamId || null,
      teamRunsScored: req.body.teamRunsScored,
      teamBallsFaced: req.body.teamBallsFaced,
      teamAllOut: req.body.teamAllOut,
      teamQuotaOvers: req.body.teamQuotaOvers || tournament.oversPerInnings,
      opponentRunsScored: req.body.opponentRunsScored,
      opponentBallsFaced: req.body.opponentBallsFaced,
      opponentAllOut: req.body.opponentAllOut,
      opponentQuotaOvers: req.body.opponentQuotaOvers || tournament.oversPerInnings,
      outcome: req.body.outcome,
      pointsSystem: tournament.pointsSystem,
      tieBreakRules: tournament.tieBreakRules,
    });
    res.json({ success: true, data: { currentStandings: standings, simulation } });
  })
);

// GET /api/v1/matches/:matchId/nrr-prediction — Live match authoritative scenario data
router.get(
  '/matches/:matchId/nrr-prediction',
  optionalAuthenticate,
  asyncHandler(async (req, res) => {
    const match = await Match.findById(req.params.matchId)
      .populate('teamAId', 'name shortName')
      .populate('teamBId', 'name shortName')
      .lean();
    if (!match) throw new NotFoundError('Match not found');

    const tournament = await resolveAccessibleTournament(match.tournamentId, req.user);
    const [standings, innings] = await Promise.all([
      getTournamentPointsTable(tournament),
      Innings.find({ matchId: match._id }).sort({ inningsNumber: 1 }).lean(),
    ]);

    const inn1 = innings.find((i) => i.inningsNumber === 1) || null;
    const inn2 = innings.find((i) => i.inningsNumber === 2) || null;

    let liveChasePrediction = null;
    if (inn1 && inn1.status === 'COMPLETED' && match.status !== 'COMPLETED') {
      const chasingTeamId = String(inn1.bowlingTeamId);
      const oppTeamId = String(inn1.battingTeamId);
      liveChasePrediction = predictChaseScenarios({
        currentStandings: standings,
        teamId: chasingTeamId,
        opponentTeamId: oppTeamId,
        targetRuns: inn1.totalRuns + 1,
        oversQuota: inn2?.oversLimit || match.oversPerInnings || tournament.oversPerInnings,
        currentRuns: inn2?.totalRuns || 0,
        currentLegalBalls: inn2?.legalBalls || 0,
        opponentFirstInningsAllOut: inn1.completionReason === 'ALL_OUT' || inn1.wickets >= (inn1.maxWickets ?? 10),
        goalType: 'OVERTAKE_NEXT',
        pointsSystem: tournament.pointsSystem,
        tieBreakRules: tournament.tieBreakRules,
      });
    }

    res.json({
      success: true,
      data: {
        isSimulation: true,
        label: 'Live scenario — not an official result',
        matchId: String(match._id),
        matchStatus: match.status,
        tournament: { _id: tournament._id, name: tournament.name, slug: tournament.slug, oversPerInnings: tournament.oversPerInnings },
        standings,
        liveChasePrediction,
        lastUpdatedAt: new Date().toISOString(),
      },
    });
  })
);

// POST /api/v1/tournaments/:idOrSlug/net-run-rate/recalculate — Admin-only authoritative refresh + Socket broadcast
router.post(
  '/tournaments/:idOrSlug/net-run-rate/recalculate',
  authenticate,
  asyncHandler(async (req, res) => {
    const tournament = await resolveAccessibleTournament(req.params.idOrSlug, req.user);
    const allowed = await isTournamentAdmin(req.user, tournament._id);
    if (!allowed) throw new ForbiddenError('Tournament administrator permission required.');

    const standings = await getTournamentPointsTable(tournament);
    const io = req.app.get('io');
    if (io) {
      io.to(`tournament:${tournament._id}`).emit('leaderboard:updated', {
        tournamentId: String(tournament._id),
        lastUpdatedAt: new Date().toISOString(),
      });
    }

    res.json({
      success: true,
      data: {
        pointsTable: standings,
        calculationVersion: NRR_CALCULATION_VERSION,
        lastUpdatedAt: new Date().toISOString(),
      },
    });
  })
);

export default router;
