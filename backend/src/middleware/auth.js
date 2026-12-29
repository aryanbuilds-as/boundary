import { User } from '../models/index.js';
import { verifyAccessToken } from '../services/tokenService.js';
import { UnauthorizedError } from '../utils/errors.js';

// Short-TTL in-memory user cache to eliminate an Atlas round-trip on every rapid ball click
const USER_CACHE_TTL_MS = 30 * 1000;
const userCache = new Map();

export function invalidateUserCache(userId) {
  if (userId) userCache.delete(String(userId));
}

async function fetchActiveUser(userId) {
  const key = String(userId);
  if (process.env.NODE_ENV !== 'test') {
    const cached = userCache.get(key);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.user;
    }
  }
  const user = await User.findById(userId)
    .select('name username email accountType isActive tokenVersion avatarUrl')
    .lean();
  if (process.env.NODE_ENV !== 'test' && user && user.isActive) {
    if (userCache.size > 500) userCache.clear();
    userCache.set(key, { user, expiresAt: Date.now() + USER_CACHE_TTL_MS });
  }
  return user;
}

function extractBearer(req) {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) return header.slice(7).trim();
  return null;
}

export async function authenticate(req, res, next) {
  try {
    const token = extractBearer(req) || req.cookies?.accessToken;
    if (!token) throw new UnauthorizedError('Authentication required');

    const payload = verifyAccessToken(token);
    const user = await fetchActiveUser(payload.sub);
    if (!user || !user.isActive) {
      throw new UnauthorizedError('Account not found or inactive');
    }
    if ((user.tokenVersion || 0) !== (payload.tv || 0)) {
      invalidateUserCache(payload.sub);
      throw new UnauthorizedError('Session has been invalidated. Please log in again.');
    }

    req.user = user;
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return next(new UnauthorizedError('Access token expired', 'TOKEN_EXPIRED'));
    }
    if (err.name === 'JsonWebTokenError') {
      return next(new UnauthorizedError('Invalid access token', 'INVALID_TOKEN'));
    }
    next(err);
  }
}

export async function optionalAuthenticate(req, res, next) {
  try {
    const token = extractBearer(req) || req.cookies?.accessToken;
    if (!token) return next();
    const payload = verifyAccessToken(token);
    const user = await fetchActiveUser(payload.sub);
    if (user && user.isActive && (user.tokenVersion || 0) === (payload.tv || 0)) {
      req.user = user;
    }
  } catch {
    // Public routes proceed unauthenticated when token is invalid/expired
  }
  next();
}
