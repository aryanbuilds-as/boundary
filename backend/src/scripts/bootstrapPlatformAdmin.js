import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';
import { connectDb, disconnectDb } from '../config/db.js';
import { User, ActivityLog } from '../models/index.js';
import { logger } from '../utils/logger.js';

/**
 * Controlled one-time bootstrap script for the initial PLATFORM_ADMIN.
 * Never exposed via public HTTP API. Never hardcodes production credentials.
 *
 * Usage:
 *   ALLOW_ADMIN_BOOTSTRAP=true \
 *   BOOTSTRAP_ADMIN_NAME="Platform Operator" \
 *   BOOTSTRAP_ADMIN_EMAIL="admin@yourdomain.com" \
 *   BOOTSTRAP_ADMIN_USERNAME="platform_admin" \
 *   BOOTSTRAP_ADMIN_PASSWORD="<strong-random-password>" \
 *   npm run bootstrap-admin --prefix backend
 */
async function main() {
  if (process.env.ALLOW_ADMIN_BOOTSTRAP !== 'true') {
    throw new Error('Set ALLOW_ADMIN_BOOTSTRAP=true explicitly to run initial platform-admin bootstrap.');
  }

  const name = process.env.BOOTSTRAP_ADMIN_NAME;
  const email = process.env.BOOTSTRAP_ADMIN_EMAIL?.toLowerCase().trim();
  const username = process.env.BOOTSTRAP_ADMIN_USERNAME?.toLowerCase().trim();
  const password = process.env.BOOTSTRAP_ADMIN_PASSWORD;

  if (!name || !email || !username || !password || password.length < 10) {
    throw new Error('BOOTSTRAP_ADMIN_NAME, EMAIL, USERNAME, and PASSWORD (min 10 chars) are all required.');
  }

  await connectDb(env.mongodbUri);

  const existingAdmin = await User.findOne({ accountType: 'PLATFORM_ADMIN' }).lean();
  if (existingAdmin) {
    throw new Error('A PLATFORM_ADMIN already exists. Bootstrap is disabled after initial provisioning.');
  }

  const existingUser = await User.findOne({ $or: [{ email }, { username }] }).lean();
  if (existingUser) {
    throw new Error('A user with this email or username already exists.');
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const admin = await User.create({
    name,
    username,
    email,
    passwordHash,
    accountType: 'PLATFORM_ADMIN',
  });

  await ActivityLog.create({
    actorUserId: admin._id,
    entityType: 'User',
    entityId: admin._id,
    action: 'PLATFORM_ADMIN_BOOTSTRAPPED',
    summary: `Initial PLATFORM_ADMIN provisioned (@${admin.username})`,
    after: { accountType: 'PLATFORM_ADMIN' },
  });

  logger.info('Initial PLATFORM_ADMIN created successfully. Remember to disable ALLOW_ADMIN_BOOTSTRAP.', {
    username: admin.username,
    email: admin.email,
  });

  await disconnectDb();
}

main().catch(async (err) => {
  logger.error('Bootstrap failed', { error: err.message });
  await disconnectDb();
  process.exit(1);
});
