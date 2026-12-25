import { api, getErrorMessage } from '../services/api.js';
import { getQueuedDeliveries, updateQueuedDelivery, removeQueuedDelivery } from './db.js';

/**
 * Flushes queued offline deliveries for a match in strict FIFO order using idempotent clientEventId.
 * Never silently discards failed or conflicting events.
 */
export async function syncPendingDeliveries(matchId) {
  const queued = await getQueuedDeliveries(matchId);
  const pending = queued.filter((q) => q.status === 'PENDING' || q.status === 'FAILED');

  let syncedCount = 0;
  let failedCount = 0;
  let conflictCount = 0;

  for (const item of pending) {
    await updateQueuedDelivery(item.clientEventId, { status: 'SYNCING', attempts: (item.attempts || 0) + 1 });
    try {
      await api.post(`/matches/${matchId}/deliveries`, item.payload);
      await removeQueuedDelivery(item.clientEventId);
      syncedCount += 1;
    } catch (err) {
      const status = err?.response?.status;
      const msg = getErrorMessage(err, 'Sync failed');
      if (status === 409 || status === 400 || status === 403) {
        await updateQueuedDelivery(item.clientEventId, { status: 'CONFLICT', lastError: msg });
        conflictCount += 1;
      } else {
        await updateQueuedDelivery(item.clientEventId, { status: 'FAILED', lastError: msg });
        failedCount += 1;
        break; // Stop FIFO flush on network interruption
      }
    }
  }

  return { syncedCount, failedCount, conflictCount, remaining: (await getQueuedDeliveries(matchId)).length };
}
