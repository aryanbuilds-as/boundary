import { ForbiddenError } from '../utils/errors.js';
import {
  isPlatformAdmin,
  isTournamentAdmin,
  isMatchAdmin,
  canScoreMatch,
  canManageManOfTheMatch,
} from '../services/permissions/permissionService.js';

export function requirePlatformAdmin(req, res, next) {
  if (!isPlatformAdmin(req.user)) {
    return next(new ForbiddenError('Platform administrator permission required'));
  }
  next();
}

export function requireTournamentAdmin(paramName = 'tournamentId') {
  return async (req, res, next) => {
    try {
      const tournamentId = req.params[paramName] || req.body?.tournamentId;
      const allowed = await isTournamentAdmin(req.user, tournamentId);
      if (!allowed) {
        return next(new ForbiddenError('Tournament administrator permission required for this tournament'));
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}

export function requireMatchAdmin(paramName = 'matchId') {
  return async (req, res, next) => {
    try {
      const matchId = req.params[paramName] || req.body?.matchId;
      const allowed = await isMatchAdmin(req.user, matchId);
      if (!allowed) {
        return next(new ForbiddenError('Match administrator permission required for this match'));
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}

export function requireMatchScorer(paramName = 'matchId') {
  return async (req, res, next) => {
    try {
      const matchId = req.params[paramName] || req.body?.matchId;
      const allowed = await canScoreMatch(req.user, matchId);
      if (!allowed) {
        return next(new ForbiddenError('You are not authorized to score this match'));
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}

export function requireMotmAdmin(paramName = 'matchId') {
  return async (req, res, next) => {
    try {
      const matchId = req.params[paramName];
      const allowed = await canManageManOfTheMatch(req.user, matchId);
      if (!allowed) {
        return next(new ForbiddenError('Only tournament admins or platform admins can manage Man of the Match'));
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}
