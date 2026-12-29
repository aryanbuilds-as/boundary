import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { User, RefreshToken } from '../models/index.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { BadRequestError, ConflictError, UnauthorizedError } from '../utils/errors.js';
import { validate } from '../middleware/validate.js';
import { authenticate, invalidateUserCache } from '../middleware/auth.js';
import { authLimiter } from '../middleware/rateLimit.js';
import { registerSchema, loginSchema, changePasswordSchema } from '../validators/schemas.js';
import { issueTokenPair, revokeRefreshToken, verifyRefreshToken, hashToken } from '../services/tokenService.js';
import { getUserPermissionsSummary } from '../services/permissions/permissionService.js';
import { serializeSelfUser } from '../utils/serializers.js';
import { env } from '../config/env.js';

const router = Router();

function setAuthCookies(res, { accessToken, refreshToken }) {
  const base = { httpOnly: true, sameSite: 'lax', secure: env.cookieSecure };
  res.cookie('accessToken', accessToken, { ...base, maxAge: 15 * 60 * 1000 });
  res.cookie('refreshToken', refreshToken, { ...base, maxAge: 7 * 24 * 60 * 60 * 1000, path: '/api/v1/auth' });
}

// POST /api/v1/auth/register — creates USER ONLY; rejects role/accountType/privilege fields
router.post(
  '/register',
  authLimiter,
  (req, _res, next) => {
    const forbiddenFields = ['role', 'accountType', 'isAdmin', 'isPlatformAdmin', 'permissions', 'roles'];
    const found = forbiddenFields.filter((f) => Object.prototype.hasOwnProperty.call(req.body || {}, f));
    if (found.length > 0) {
      return next(new BadRequestError(`Privilege fields are not allowed during registration: ${found.join(', ')}`, null, 'PRIVILEGE_ESCALATION_REJECTED'));
    }
    next();
  },
  validate(registerSchema),
  asyncHandler(async (req, res) => {
    const { name, username, email, password } = req.body;
    const existing = await User.findOne({ $or: [{ email }, { username }] }).lean();
    if (existing) {
      throw new ConflictError(existing.email === email ? 'Email is already registered' : 'Username is already taken');
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const user = await User.create({
      name,
      username,
      email,
      passwordHash,
      accountType: 'USER', // Always USER; never configurable via public signup
    });

    const tokens = await issueTokenPair(user, req.headers['user-agent'] || null);
    setAuthCookies(res, tokens);
    const permissions = await getUserPermissionsSummary(user);

    res.status(201).json({
      success: true,
      data: {
        user: serializeSelfUser(user),
        permissions,
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
      },
    });
  })
);

// POST /api/v1/auth/login — common login for every account holder
router.post(
  '/login',
  authLimiter,
  validate(loginSchema),
  asyncHandler(async (req, res) => {
    const { identifier, password } = req.body;
    const lookup = identifier.toLowerCase();

    const user = await User.findOne({ $or: [{ email: lookup }, { username: lookup }] }).select('+passwordHash');
    if (!user || !user.isActive) {
      throw new UnauthorizedError('Invalid email/username or password');
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedError('Invalid email/username or password');
    }

    const tokens = await issueTokenPair(user, req.headers['user-agent'] || null);
    setAuthCookies(res, tokens);
    const permissions = await getUserPermissionsSummary(user);

    res.json({
      success: true,
      data: {
        user: serializeSelfUser(user),
        permissions,
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
      },
    });
  })
);

// POST /api/v1/auth/refresh — rotate refresh token and issue new access token
router.post(
  '/refresh',
  asyncHandler(async (req, res) => {
    const raw = req.body?.refreshToken || req.cookies?.refreshToken;
    if (!raw) throw new UnauthorizedError('Refresh token required');

    let payload;
    try {
      payload = verifyRefreshToken(raw);
    } catch {
      throw new UnauthorizedError('Invalid or expired refresh token');
    }

    const stored = await RefreshToken.findOne({
      tokenHash: hashToken(raw),
      revokedAt: null,
      expiresAt: { $gt: new Date() },
    });
    if (!stored) throw new UnauthorizedError('Refresh token has been revoked or expired');

    const user = await User.findById(payload.sub);
    if (!user || !user.isActive || (user.tokenVersion || 0) !== (payload.tv || 0)) {
      throw new UnauthorizedError('Account session is no longer valid');
    }

    stored.revokedAt = new Date();
    await stored.save();

    const tokens = await issueTokenPair(user, req.headers['user-agent'] || null);
    setAuthCookies(res, tokens);

    res.json({
      success: true,
      data: { accessToken: tokens.accessToken, refreshToken: tokens.refreshToken },
    });
  })
);

// POST /api/v1/auth/logout
router.post(
  '/logout',
  asyncHandler(async (req, res) => {
    const raw = req.body?.refreshToken || req.cookies?.refreshToken;
    if (raw) await revokeRefreshToken(raw);
    res.clearCookie('accessToken');
    res.clearCookie('refreshToken', { path: '/api/v1/auth' });
    res.json({ success: true, data: { message: 'Logged out successfully' } });
  })
);

// POST /api/v1/auth/change-password (authenticated only)
router.post(
  '/change-password',
  authenticate,
  validate(changePasswordSchema),
  asyncHandler(async (req, res) => {
    const user = await User.findById(req.user._id).select('+passwordHash');
    const valid = await bcrypt.compare(req.body.currentPassword, user.passwordHash);
    if (!valid) throw new BadRequestError('Current password is incorrect');

    user.passwordHash = await bcrypt.hash(req.body.newPassword, 12);
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    await user.save();
    invalidateUserCache(user._id);
    await RefreshToken.updateMany({ userId: user._id, revokedAt: null }, { revokedAt: new Date() });

    const tokens = await issueTokenPair(user, req.headers['user-agent'] || null);
    setAuthCookies(res, tokens);

    res.json({
      success: true,
      data: {
        message: 'Password updated successfully',
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
      },
    });
  })
);

// NOTE: Forgot-password and reset-password endpoints are intentionally NOT implemented.

export default router;
