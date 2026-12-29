import { User } from '../models/index.js';
import { verifyAccessToken } from '../services/tokenService.js';
import { UnauthorizedError } from '../utils/errors.js';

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
    const user = await User.findById(payload.sub)
      .select('name username email accountType isActive tokenVersion avatarUrl')
      .lean();
    if (!user || !user.isActive) {
      throw new UnauthorizedError('Account not found or inactive');
    }
    if ((user.tokenVersion || 0) !== (payload.tv || 0)) {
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
    const user = await User.findById(payload.sub)
      .select('name username email accountType isActive tokenVersion avatarUrl')
      .lean();
    if (user && user.isActive && (user.tokenVersion || 0) === (payload.tv || 0)) {
      req.user = user;
    }
  } catch {
    // Public routes proceed unauthenticated when token is invalid/expired
  }
  next();
}
