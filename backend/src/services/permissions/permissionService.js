import {
  TournamentMember,
  ScoringAssignment,
  MatchAdminAssignment,
  Match,
  PlayerProfile,
} from '../../models/index.js';

export function isPlatformAdmin(user) {
  return Boolean(user && user.accountType === 'PLATFORM_ADMIN');
}

export async function isTournamentAdmin(user, tournamentId) {
  if (!user || !tournamentId) return false;
  if (isPlatformAdmin(user)) return true;
  const member = await TournamentMember.findOne({
    tournamentId,
    userId: user._id,
    role: 'TOURNAMENT_ADMIN',
    status: 'ACTIVE',
  }).lean();
  return Boolean(member);
}

export async function isMatchAdmin(user, matchId) {
  if (!user || !matchId) return false;
  if (isPlatformAdmin(user)) return true;
  const [match, assign] = await Promise.all([
    Match.findById(matchId).select('tournamentId createdByUserId isStandalone').lean(),
    MatchAdminAssignment.findOne({ matchId, userId: user._id, status: 'ACTIVE' }).select('_id').lean(),
  ]);
  if (!match) return false;
  if (!match.tournamentId && String(match.createdByUserId) === String(user._id)) return true;
  if (assign) return true;
  return match.tournamentId ? isTournamentAdmin(user, match.tournamentId) : false;
}

export async function isAssignedScorer(user, matchId) {
  if (!user || !matchId) return false;
  const assign = await ScoringAssignment.findOne({
    matchId,
    userId: user._id,
    status: 'ACTIVE',
  }).lean();
  return Boolean(assign);
}

/**
 * Can score a match: Platform Admin, Tournament Admin of that tournament,
 * active assigned Scorer of that match, or Match Admin ONLY if explicitly permitted.
 */
export async function canScoreMatch(user, matchId) {
  if (!user || !matchId) return false;
  if (isPlatformAdmin(user)) return true;
  const [match, scorerAssign, matchAdmin] = await Promise.all([
    Match.findById(matchId).select('tournamentId createdByUserId isStandalone').lean(),
    ScoringAssignment.findOne({ matchId, userId: user._id, status: 'ACTIVE' }).select('_id').lean(),
    MatchAdminAssignment.findOne({ matchId, userId: user._id, status: 'ACTIVE', permissions: 'SCORE_MATCH' }).select('_id').lean(),
  ]);
  if (!match) return false;
  if (!match.tournamentId && String(match.createdByUserId) === String(user._id)) return true;
  if (scorerAssign || matchAdmin) return true;
  return match.tournamentId ? isTournamentAdmin(user, match.tournamentId) : false;
}

/**
 * Can override Man of the Match & view MOTM private audit history:
 * Tournament Admin of that tournament, creator of a standalone match, or Platform Admin.
 */
export async function canManageManOfTheMatch(user, matchId) {
  if (!user || !matchId) return false;
  if (isPlatformAdmin(user)) return true;
  const match = await Match.findById(matchId).select('tournamentId createdByUserId isStandalone').lean();
  if (!match) return false;
  if (!match.tournamentId && String(match.createdByUserId) === String(user._id)) return true;
  return match.tournamentId ? isTournamentAdmin(user, match.tournamentId) : false;
}

/**
 * Loads scoped workspace summary for the authenticated user.
 */
export async function getUserPermissionsSummary(user) {
  if (!user) return null;
  const [memberships, scorerAssignments, matchAdminAssignments, linkedProfile] = await Promise.all([
    TournamentMember.find({ userId: user._id, status: 'ACTIVE' }).select('tournamentId role').lean(),
    ScoringAssignment.find({ userId: user._id, status: 'ACTIVE' }).select('matchId').lean(),
    MatchAdminAssignment.find({ userId: user._id, status: 'ACTIVE' }).select('matchId permissions').lean(),
    PlayerProfile.findOne({ userId: user._id }).select('_id fullName playingRole jerseyNumber photoUrl profileStatus').lean(),
  ]);

  return {
    accountType: user.accountType,
    isPlatformAdmin: user.accountType === 'PLATFORM_ADMIN',
    adminTournamentIds: memberships.map((m) => String(m.tournamentId)),
    assignedScorerMatchIds: scorerAssignments.map((s) => String(s.matchId)),
    matchAdminMatchIds: matchAdminAssignments.map((m) => String(m.matchId)),
    linkedPlayerProfile: linkedProfile || null,
  };
}
