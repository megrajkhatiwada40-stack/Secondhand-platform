import prisma from '../config/prisma.js';
import ApiError from '../utils/ApiError.js';
import { verifyAccessToken } from '../utils/tokens.js';
import { ACCOUNT_STATUS } from '../constants/enums.js';

const USER_SELECT = {
  id: true,
  email: true,
  fullName: true,
  phone: true,
  avatarUrl: true,
  role: true,
  status: true,
  tokenVersion: true,
};

function extractBearerToken(req) {
  const header = req.headers.authorization;
  if (!header || typeof header !== 'string') return null;
  const [scheme, token] = header.split(' ');
  if (!/^Bearer$/i.test(scheme || '') || !token) return null;
  return token.trim();
}

function assertTokenVersion(payload, user) {
  const tokenVersion = Number.isInteger(payload.ver) ? payload.ver : 0;
  if (tokenVersion !== user.tokenVersion) {
    throw ApiError.unauthorized('Access token has been revoked. Please sign in again.', {
      code: 'TOKEN_REVOKED',
    });
  }
}

async function loadActiveUser(userId) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: USER_SELECT,
  });
  if (!user) {
    throw ApiError.unauthorized('Account no longer exists', { code: 'ACCOUNT_NOT_FOUND' });
  }
  if (user.status !== ACCOUNT_STATUS.ACTIVE) {
    throw new ApiError(403, 'Your account has been suspended. Please contact support.', {
      code: 'ACCOUNT_SUSPENDED',
    });
  }
  return user;
}

export async function authenticate(req, res, next) {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      throw ApiError.unauthorized('Authentication token is required', {
        code: 'MISSING_TOKEN',
      });
    }

    let payload;
    try {
      payload = verifyAccessToken(token);
    } catch (error) {
      if (error?.name === 'TokenExpiredError') {
        throw ApiError.unauthorized('Access token has expired', { code: 'TOKEN_EXPIRED' });
      }
      throw ApiError.unauthorized('Invalid access token', { code: 'INVALID_TOKEN' });
    }

    req.user = await loadActiveUser(payload.sub);
    assertTokenVersion(payload, req.user);
    return next();
  } catch (error) {
    return next(error);
  }
}

/**
 * Attaches req.user when a valid token is supplied, otherwise continues as an
 * anonymous request. Used for public product detail (owner preview).
 */
export async function optionalAuthenticate(req, res, next) {
  const token = extractBearerToken(req);
  if (!token) return next();
  try {
    const payload = verifyAccessToken(token);
    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: USER_SELECT,
    });
    if (user && user.status === ACCOUNT_STATUS.ACTIVE) {
      const tokenVersion = Number.isInteger(payload.ver) ? payload.ver : 0;
      if (tokenVersion === user.tokenVersion) req.user = user;
    }
  } catch {
    // Ignore invalid/expired tokens for optional auth.
  }
  return next();
}

/**
 * Blocks logged-in users whose linked salesperson profile is not approved.
 * Pending, rejected and suspended sellers can still use regular user features
 * and manage their profile, but cannot publish inventory.
 */
export async function requireApprovedSalesperson(req, res, next) {
  try {
    if (!req.user) throw ApiError.unauthorized();
    if (req.user.role === 'ADMIN') return next();
    const profile = await prisma.salespersonProfile.findUnique({
      where: { userId: req.user.id },
    });
    if (!profile) {
      throw ApiError.forbidden('Salesperson profile not found', {
        code: 'SALESPERSON_PROFILE_MISSING',
      });
    }
    if (profile.status !== 'APPROVED') {
      throw ApiError.forbidden(
        'Your salesperson account is not approved to sell yet',
        { code: 'SALESPERSON_NOT_APPROVED', details: { status: profile.status } }
      );
    }
    req.salespersonProfile = profile;
    return next();
  } catch (error) {
    return next(error);
  }
}
