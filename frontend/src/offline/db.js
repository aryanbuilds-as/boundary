import { openDB } from 'idb';

const DB_NAME = 'boundary-offline-db';
const DB_VERSION = 1;

let dbPromise = null;

export function getOfflineDb() {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('matchSnapshots')) {
          db.createObjectStore('matchSnapshots', { keyPath: 'matchId' });
        }
        if (!db.objectStoreNames.contains('deliveryQueue')) {
          const store = db.createObjectStore('deliveryQueue', { keyPath: 'clientEventId' });
          store.createIndex('byMatch', 'matchId');
          store.createIndex('byStatus', 'status');
        }
      },
    });
  }
  return dbPromise;
}

export async function cacheMatchSnapshot(matchId, payload) {
  const db = await getOfflineDb();
  await db.put('matchSnapshots', { matchId: String(matchId), payload, cachedAt: Date.now() });
}

export async function getCachedMatchSnapshot(matchId) {
  const db = await getOfflineDb();
  return db.get('matchSnapshots', String(matchId));
}

export async function enqueueDelivery(matchId, eventPayload) {
  const db = await getOfflineDb();
  const record = {
    clientEventId: eventPayload.clientEventId,
    matchId: String(matchId),
    payload: eventPayload,
    status: 'PENDING', // PENDING | SYNCING | FAILED | CONFLICT
    attempts: 0,
    lastError: null,
    createdAt: Date.now(),
  };
  await db.put('deliveryQueue', record);
  return record;
}

export async function getQueuedDeliveries(matchId) {
  const db = await getOfflineDb();
  const all = await db.getAllFromIndex('deliveryQueue', 'byMatch', String(matchId));
  return all.sort((a, b) => a.createdAt - b.createdAt);
}

export async function updateQueuedDelivery(clientEventId, patch) {
  const db = await getOfflineDb();
  const existing = await db.get('deliveryQueue', clientEventId);
  if (!existing) return null;
  const updated = { ...existing, ...patch };
  await db.put('deliveryQueue', updated);
  return updated;
}

export async function removeQueuedDelivery(clientEventId) {
  const db = await getOfflineDb();
  await db.delete('deliveryQueue', clientEventId);
}
