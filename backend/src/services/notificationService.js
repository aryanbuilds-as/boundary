import { Notification } from '../models/index.js';
import { logger } from '../utils/logger.js';

export async function createNotification({ userId, type, title, message, link = null, io = null }) {
  try {
    const doc = await Notification.create({ userId, type, title, message, link });
    if (io) {
      io.to(`user:${userId}`).emit('notification:created', doc);
    }
    return doc;
  } catch (err) {
    logger.error('Failed to create notification', { userId, type, error: err.message });
    return null;
  }
}
