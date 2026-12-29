import { z } from 'zod';

const objectId = z.string().regex(/^[a-fA-F0-9]{24}$/, 'Invalid ID format');
const optionalUrl = z.preprocess(
  (v) => (v === '' ? null : v),
  z.string().url('Must be a valid URL').nullable().optional()
);

// Public registration STRICTLY forbids client-supplied role/accountType/isAdmin privileges.
// We use .passthrough() only to explicitly reject forbidden keys inside the validator via superRefine.
export const registerSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    username: z
      .string()
      .trim()
      .toLowerCase()
      .min(3)
      .max(40)
      .regex(/^[a-z0-9._-]+$/, 'Username may contain lowercase letters, numbers, dots, underscores, and hyphens'),
    email: z.string().trim().toLowerCase().email().max(180),
    password: z.string().min(8).max(128),
  })
  .strict();

export const loginSchema = z.object({
  identifier: z.string().trim().min(1, 'Email or username is required'),
  password: z.string().min(1, 'Password is required'),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8).max(128),
});

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  avatarUrl: optionalUrl,
});

export const createTournamentSchema = z.object({
  name: z.string().trim().min(3).max(140),
  description: z.string().trim().max(2000).optional(),
  logoUrl: optionalUrl,
  bannerUrl: optionalUrl,
  location: z.string().trim().max(160).optional(),
  format: z.enum(['T10', 'T20', 'ODI', 'CUSTOM']).default('T20'),
  oversPerInnings: z.coerce.number().int().min(1).max(100).default(20),
  maxOversPerBowler: z.coerce.number().int().min(1).max(50).optional(),
  playersPerTeam: z.coerce.number().int().min(2).max(15).default(11),
  startDate: z.string().min(1),
  endDate: z.string().min(1),
  visibility: z.enum(['PUBLIC', 'PRIVATE', 'UNLISTED']).default('PUBLIC'),
  status: z.enum(['DRAFT', 'UPCOMING', 'LIVE', 'COMPLETED', 'ARCHIVED']).default('UPCOMING'),
  pointsSystem: z
    .object({
      win: z.coerce.number().min(0).default(2),
      loss: z.coerce.number().min(0).default(0),
      tie: z.coerce.number().min(0).default(1),
      noResult: z.coerce.number().min(0).default(1),
      bonusPointsEnabled: z.boolean().default(false),
    })
    .optional(),
  mvpBenchmarks: z
    .object({
      parStrikeRateFirstInnings: z.coerce.number().positive(),
      parStrikeRateSecondInnings: z.coerce.number().positive(),
      parEconomyRate: z.coerce.number().positive(),
    })
    .nullable()
    .optional(),
  customRules: z
    .object({
      wideRuns: z.coerce.number().int().min(1).max(5).default(1),
      noBallRuns: z.coerce.number().int().min(1).max(5).default(1),
      superOverEnabled: z.boolean().default(false),
    })
    .optional(),
});

export const updateTournamentSchema = createTournamentSchema.partial();

export const createTeamSchema = z.object({
  name: z.string().trim().min(2).max(100),
  shortName: z.string().trim().min(2).max(8).toUpperCase(),
  logoUrl: optionalUrl,
  primaryColor: z.string().trim().max(20).optional(),
  city: z.string().trim().max(80).nullable().optional(),
  description: z.string().trim().max(500).nullable().optional(),
  group: z.string().trim().max(40).nullable().optional(),
});

export const createPlayerSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required').max(120),
  phone: z.string().trim().min(7, 'Mobile number is required').max(32),
  email: z.string().trim().toLowerCase().email().max(180).optional().or(z.literal('')).nullable(),
  playingRole: z.enum(['BATTER', 'BOWLER', 'ALL_ROUNDER', 'WICKETKEEPER']).nullable().optional(),
  jerseyNumber: z.coerce.number().int().min(0).max(999).nullable().optional(),
  battingStyle: z.string().trim().max(60).nullable().optional(),
  bowlingStyle: z.string().trim().max(60).nullable().optional(),
  photoUrl: optionalUrl,
  dateOfBirth: z.string().nullable().optional(),
  teamId: objectId.nullable().optional(),
});

export const updatePlayerSchema = createPlayerSchema.partial();

export const createMatchSchema = z.object({
  matchNumber: z.coerce.number().int().min(1).optional(),
  title: z.string().trim().max(180).optional(),
  teamAId: objectId,
  teamBId: objectId,
  venue: z.string().trim().max(160).optional(),
  scheduledAt: z.string().min(1),
  format: z.enum(['T10', 'T20', 'ODI', 'CUSTOM']).optional(),
  oversPerInnings: z.coerce.number().int().min(1).max(100).optional(),
  maxOversPerBowler: z.coerce.number().int().min(1).max(50).optional(),
  playersPerTeam: z.coerce.number().int().min(2).max(15).optional(),
});

export const updateMatchSchema = z.object({
  venue: z.string().trim().max(160).optional(),
  scheduledAt: z.string().optional(),
  status: z.enum(['SCHEDULED', 'LIVE', 'INNINGS_BREAK', 'COMPLETED', 'ABANDONED', 'POSTPONED']).optional(),
  oversPerInnings: z.coerce.number().int().min(1).max(100).optional(),
  toss: z
    .object({
      winnerTeamId: objectId.nullable(),
      decision: z.enum(['BAT', 'BOWL']).nullable(),
    })
    .optional(),
  playingXiTeamA: z
    .array(z.object({ playerId: objectId, isCaptain: z.boolean().default(false), isWicketkeeper: z.boolean().default(false) }))
    .optional(),
  playingXiTeamB: z
    .array(z.object({ playerId: objectId, isCaptain: z.boolean().default(false), isWicketkeeper: z.boolean().default(false) }))
    .optional(),
  result: z
    .object({
      type: z.enum(['WIN_BY_RUNS', 'WIN_BY_WICKETS', 'TIE', 'NO_RESULT', 'ABANDONED']).nullable(),
      winnerTeamId: objectId.nullable(),
      margin: z.number().nullable(),
      summary: z.string().max(240),
    })
    .optional(),
});

export const assignScorerSchema = z.object({
  userId: objectId,
  note: z.string().trim().max(300).optional(),
});

export const assignMatchAdminSchema = z.object({
  userId: objectId,
  permissions: z.array(z.enum(['MANAGE_MATCH_PLAYERS', 'MANAGE_PLAYING_XI', 'SCORE_MATCH'])).optional(),
});

export const startInningsSchema = z.object({
  inningsNumber: z.coerce.number().int().min(1).max(4),
  battingTeamId: objectId,
  bowlingTeamId: objectId,
  strikerId: objectId,
  nonStrikerId: objectId,
  bowlerId: objectId,
  oversLimit: z.coerce.number().int().min(1).max(100).optional(),
});

export const recordDeliverySchema = z.object({
  clientEventId: z.string().trim().min(4).max(120),
  inningsId: objectId.optional(),
  strikerId: objectId.optional(),
  nonStrikerId: objectId.optional(),
  bowlerId: objectId.optional(),
  batterRuns: z.coerce.number().int().min(0).max(7).default(0),
  overthrowRuns: z.coerce.number().int().min(0).max(10).default(0),
  isWide: z.boolean().optional(),
  isNoBall: z.boolean().optional(),
  extras: z
    .object({
      wide: z.coerce.number().int().min(0).max(10).default(0),
      noBall: z.coerce.number().int().min(0).max(10).default(0),
      bye: z.coerce.number().int().min(0).max(10).default(0),
      legBye: z.coerce.number().int().min(0).max(10).default(0),
      penalty: z.coerce.number().int().min(0).max(10).default(0),
    })
    .optional(),
  wicket: z
    .object({
      type: z.enum([
        'BOWLED',
        'CAUGHT',
        'LBW',
        'RUN_OUT',
        'STUMPED',
        'HIT_WICKET',
        'OBSTRUCTING_FIELD',
        'HIT_BALL_TWICE',
        'TIMED_OUT',
        'RETIRED_OUT',
      ]),
      dismissedPlayerId: objectId,
      fielderId: objectId.nullable().optional(),
      assistingFielderId: objectId.nullable().optional(),
      isDirectHit: z.boolean().optional(),
      incomingBatterId: objectId.nullable().optional(),
      incomingBatterOnStrike: z.boolean().nullable().optional(),
    })
    .nullable()
    .optional(),
  retiredHurt: z
    .object({
      batterPlayerId: objectId,
      incomingBatterId: objectId,
      reason: z.string().trim().max(200).optional(),
    })
    .nullable()
    .optional(),
  runSaved: z
    .object({
      fielderId: objectId,
      runs: z.coerce.number().int().min(1).max(6),
      verified: z.boolean().default(false),
    })
    .optional(),
});

export const correctDeliverySchema = z.object({
  reason: z.string().trim().min(3, 'Correction reason is required').max(400),
  batterRuns: z.coerce.number().int().min(0).max(7).optional(),
  overthrowRuns: z.coerce.number().int().min(0).max(10).optional(),
  isWide: z.boolean().optional(),
  isNoBall: z.boolean().optional(),
  extras: z
    .object({
      wide: z.coerce.number().int().min(0).max(10).default(0),
      noBall: z.coerce.number().int().min(0).max(10).default(0),
      bye: z.coerce.number().int().min(0).max(10).default(0),
      legBye: z.coerce.number().int().min(0).max(10).default(0),
      penalty: z.coerce.number().int().min(0).max(10).default(0),
    })
    .optional(),
  wicket: z.any().nullable().optional(),
});

export const undoDeliverySchema = z.object({
  reason: z.string().trim().max(400).optional(),
});

export const overrideMotmSchema = z.object({
  playerId: objectId,
  reason: z.string().trim().min(5, 'Override reason is required (min 5 characters)').max(800),
  confirmed: z.literal(true, {
    errorMap: () => ({ message: 'Explicit confirmation is required to override Man of the Match.' }),
  }),
});

export const commentarySchema = z.object({
  text: z.string().trim().min(1).max(1000),
  overLabel: z.string().trim().max(20).optional(),
  inningsId: objectId.optional(),
});

export const appointPlatformAdminSchema = z.object({
  userId: objectId,
  reason: z.string().trim().min(5).max(400),
});

export const quickMatchSchema = z.object({
  teamAName: z.string().trim().min(2, 'Team A name is required').max(100),
  teamAShortName: z.string().trim().max(8).optional(),
  teamAPlayers: z.array(z.string().trim().min(1).max(120)).max(20).optional().default([]),
  teamBName: z.string().trim().min(2, 'Team B name is required').max(100),
  teamBShortName: z.string().trim().max(8).optional(),
  teamBPlayers: z.array(z.string().trim().min(1).max(120)).max(20).optional().default([]),
  title: z.string().trim().max(180).optional(),
  venue: z.string().trim().max(160).optional(),
  scheduledAt: z.string().optional(),
  format: z.enum(['T10', 'T20', 'ODI', 'CUSTOM']).default('CUSTOM'),
  oversPerInnings: z.coerce.number().int().min(1).max(100).default(10),
  playersPerTeam: z.coerce.number().int().min(2).max(15).default(11),
});

export const quickMatchPlayerSchema = z.object({
  fullName: z.string().trim().min(1, 'Player name is required').max(120),
  phone: z.string().trim().max(32).optional().nullable().or(z.literal('')),
  email: z.string().trim().toLowerCase().email().max(180).optional().or(z.literal('')).nullable(),
  playingRole: z.enum(['BATTER', 'BOWLER', 'ALL_ROUNDER', 'WICKETKEEPER']).nullable().optional(),
  jerseyNumber: z.coerce.number().int().min(0).max(999).nullable().optional(),
  teamId: objectId.nullable().optional(),
});

export const completeMatchPlayerSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  phone: z.string().trim().max(32).optional().nullable().or(z.literal('')),
  email: z.string().trim().toLowerCase().email().max(180).optional().or(z.literal('')).nullable(),
  playingRole: z.enum(['BATTER', 'BOWLER', 'ALL_ROUNDER', 'WICKETKEEPER']).nullable().optional(),
  jerseyNumber: z.coerce.number().int().min(0).max(999).nullable().optional(),
  battingStyle: z.string().trim().max(60).nullable().optional(),
  bowlingStyle: z.string().trim().max(60).nullable().optional(),
});
