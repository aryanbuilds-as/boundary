import { ActivityLog } from '../models/index.js';
import { logger } from '../utils/logger.js';

export async function recordActivity({
  actorUserId,
  tournamentId = null,
  matchId = null,
  entityType,
  entityId = null,
  action,
  summary,
  before = null,
  after = null,
  reason = null,
}) {
  try {
    return await ActivityLog.create({
      actorUserId,
      tournamentId,
      matchId,
      entityType,
      entityId,
      action,
      summary,
      before,
      after,
      reason,
    });
  } catch (err) {
    logger.error('Failed to record activity log', { action, error: err.message });
    return null;
  }
}
