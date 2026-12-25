import { Router } from 'express';
import { User, Tournament, Match, Notification, ActivityLog } from '../models/index.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { authenticate } from '../middleware/auth.js';
import { requirePlatformAdmin } from '../middleware/authorize.js';
import { validate } from '../middleware/validate.js';
import { updateProfileSchema, appointPlatformAdminSchema } from '../validators/schemas.js';
import { getUserPermissionsSummary } from '../services/permissions/permissionService.js';
import { serializePublicUser, serializeSelfUser } from '../utils/serializers.js';
import { recordActivity } from '../services/auditService.js';
import { NotFoundError } from '../utils/errors.js';
import { sanitizeRegex } from '../utils/slug.js';

const router = Router();

// GET /api/v1/users/me
router.get(
  '/users/me',
  authenticate,
  asyncHandler(async (req, res) => {
    const permissions = await getUserPermissionsSummary(req.user);
    res.json({
      success: true,
      data: {
        user: serializeSelfUser(req.user),
        permissions,
      },
    });
  })
);

// PATCH /api/v1/users/me
router.patch(
  '/users/me',
  authenticate,
  validate(updateProfileSchema),
  asyncHandler(async (req, res) => {
    if (req.body.name !== undefined) req.user.name = req.body.name;
    if (req.body.avatarUrl !== undefined) req.user.avatarUrl = req.body.avatarUrl;
    await req.user.save();
    res.json({ success: true, data: { user: serializeSelfUser(req.user) } });
  })
);

// GET /api/v1/users/search?q=... (for authorized scorer/admin assignment — privacy-scoped: display name & username only)
router.get(
  '/users/search',
  authenticate,
  asyncHandler(async (req, res) => {
    const q = String(req.query.q || '').trim();
    if (q.length < 2) {
      return res.json({ success: true, data: { users: [] } });
    }
    const rx = new RegExp(sanitizeRegex(q), 'i');
    const users = await User.find({
      isActive: true,
      $or: [{ name: rx }, { username: rx }, { email: rx }],
    })
      .select('name username avatarUrl')
      .limit(15)
      .lean();

    res.json({
      success: true,
      data: { users: users.map(serializePublicUser) },
    });
  })
);

// GET /api/v1/notifications
router.get(
  '/notifications',
  authenticate,
  asyncHandler(async (req, res) => {
    const notifications = await Notification.find({ userId: req.user._id })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();
    const unreadCount = await Notification.countDocuments({ userId: req.user._id, isRead: false });
    res.json({ success: true, data: { notifications, unreadCount } });
  })
);

// PATCH /api/v1/notifications/:notificationId/read
router.patch(
  '/notifications/:notificationId/read',
  authenticate,
  asyncHandler(async (req, res) => {
    const doc = await Notification.findOneAndUpdate(
      { _id: req.params.notificationId, userId: req.user._id },
      { isRead: true, readAt: new Date() },
      { new: true }
    );
    if (!doc) throw new NotFoundError('Notification not found');
    res.json({ success: true, data: { notification: doc } });
  })
);

// PATCH /api/v1/notifications/read-all
router.patch(
  '/notifications/read-all',
  authenticate,
  asyncHandler(async (req, res) => {
    await Notification.updateMany({ userId: req.user._id, isRead: false }, { isRead: true, readAt: new Date() });
    res.json({ success: true, data: { message: 'All notifications marked as read' } });
  })
);

// Platform Admin endpoints (strictly PLATFORM_ADMIN only)
router.get(
  '/platform/overview',
  authenticate,
  requirePlatformAdmin,
  asyncHandler(async (_req, res) => {
    const [totalUsers, platformAdmins, totalTournaments, liveMatches, totalMatches, recentAudit] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ accountType: 'PLATFORM_ADMIN' }),
      Tournament.countDocuments(),
      Match.countDocuments({ status: 'LIVE' }),
      Match.countDocuments(),
      ActivityLog.find().sort({ createdAt: -1 }).limit(25).populate('actorUserId', 'name username').lean(),
    ]);

    res.json({
      success: true,
      data: {
        counts: { totalUsers, platformAdmins, totalTournaments, liveMatches, totalMatches },
        recentAudit,
      },
    });
  })
);

router.get(
  '/platform/users',
  authenticate,
  requirePlatformAdmin,
  asyncHandler(async (req, res) => {
    const users = await User.find().sort({ createdAt: -1 }).limit(100).lean();
    res.json({ success: true, data: { users: users.map(serializeSelfUser) } });
  })
);

router.post(
  '/platform/appoint-admin',
  authenticate,
  requirePlatformAdmin,
  validate(appointPlatformAdminSchema),
  asyncHandler(async (req, res) => {
    const target = await User.findById(req.body.userId);
    if (!target) throw new NotFoundError('User not found');
    const prevType = target.accountType;
    target.accountType = 'PLATFORM_ADMIN';
    await target.save();

    await recordActivity({
      actorUserId: req.user._id,
      entityType: 'User',
      entityId: target._id,
      action: 'PLATFORM_ADMIN_APPOINTED',
      summary: `Appointed ${target.username} as PLATFORM_ADMIN`,
      before: { accountType: prevType },
      after: { accountType: 'PLATFORM_ADMIN' },
      reason: req.body.reason,
    });

    res.json({ success: true, data: { user: serializeSelfUser(target) } });
  })
);

export default router;
