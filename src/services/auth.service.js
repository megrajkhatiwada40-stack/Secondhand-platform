import crypto from 'node:crypto';
import prisma from '../config/prisma.js';
import env from '../config/env.js';
import ApiError from '../utils/ApiError.js';
import { disconnectUser } from '../sockets/index.js';
import { hashPassword, verifyPassword, dummyVerify } from '../utils/password.js';
import {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  hashToken,
  expiryFromToken,
} from '../utils/tokens.js';

const MAX_FAILED_LOGINS = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000;

export function sanitizeUser(user) {
  if (!user) return null;
  const {
    passwordHash,
    failedLoginAttempts,
    lockedUntil,
    tokenVersion,
    ...safe
  } = user;
  return safe;
}

function clientMeta(req) {
  return {
    ipAddress: req?.ip || null,
    userAgent: req?.headers?.['user-agent']?.slice(0, 500) || null,
  };
}

function buildTokens(user, familyId) {
  const jti = crypto.randomUUID();
  const refreshToken = signRefreshToken(user, { jti, familyId });
  const accessToken = signAccessToken(user);
  return {
    accessToken,
    refreshToken,
    jti,
    familyId,
    tokenHash: hashToken(refreshToken),
    expiresAt: expiryFromToken(refreshToken),
  };
}

async function persistRefreshToken(built, userId, req, client = prisma) {
  const meta = clientMeta(req);
  return client.refreshToken.create({
    data: {
      id: built.jti,
      userId,
      tokenHash: built.tokenHash,
      familyId: built.familyId,
      expiresAt: built.expiresAt,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    },
  });
}

function tokenResponse(user, built) {
  return {
    user: sanitizeUser(user),
    accessToken: built.accessToken,
    refreshToken: built.refreshToken,
    tokenType: 'Bearer',
    refreshTokenExpiresAt: built.expiresAt,
  };
}

export async function registerUser({ email, password, fullName, phone }) {
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    throw ApiError.conflict('An account with this email already exists', {
      code: 'EMAIL_IN_USE',
    });
  }
  const passwordHash = await hashPassword(password);
  let user;
  try {
    user = await prisma.user.create({
      data: {
        email,
        passwordHash,
        fullName,
        phone: phone || null,
        role: 'USER',
        cart: { create: {} },
        wishlist: { create: {} },
      },
    });
  } catch (error) {
    if (error?.code === 'P2002') {
      throw ApiError.conflict('An account with this email already exists', {
        code: 'EMAIL_IN_USE',
      });
    }
    throw error;
  }
  return sanitizeUser(user);
}

export async function registerSalesperson({
  email,
  password,
  fullName,
  phone,
  businessName,
  businessAddress,
  city,
  description,
  verificationDocuments,
}) {
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    throw ApiError.conflict('An account with this email already exists', {
      code: 'EMAIL_IN_USE',
    });
  }
  const passwordHash = await hashPassword(password);

  let user;
  try {
    user = await prisma.$transaction(async (tx) => {
      return tx.user.create({
        data: {
          email,
          passwordHash,
          fullName,
          phone,
          role: 'SALESPERSON',
          cart: { create: {} },
          wishlist: { create: {} },
          salespersonProfile: {
            create: {
              businessName,
              businessAddress,
              city,
              description: description || null,
              phone,
              verificationDocuments,
              status: 'PENDING',
            },
          },
        },
        include: { salespersonProfile: true },
      });
    });
  } catch (error) {
    if (error?.code === 'P2002') {
      throw ApiError.conflict('An account with this email already exists', {
        code: 'EMAIL_IN_USE',
      });
    }
    throw error;
  }

  const { salespersonProfile, ...rest } = user;
  return {
    ...sanitizeUser(rest),
    salespersonProfile,
  };
}

export async function login({ email, password, req }) {
  const user = await prisma.user.findUnique({ where: { email } });

  if (!user) {
    await dummyVerify();
    throw ApiError.unauthorized('Invalid email or password', {
      code: 'INVALID_CREDENTIALS',
    });
  }

  const now = new Date();
  if (user.lockedUntil && user.lockedUntil > now) {
    const retryAfterSeconds = Math.ceil((user.lockedUntil.getTime() - now.getTime()) / 1000);
    throw new ApiError(423, 'Account temporarily locked due to too many failed login attempts', {
      code: 'ACCOUNT_LOCKED',
      details: { lockedUntil: user.lockedUntil, retryAfterSeconds },
    });
  }

  const passwordValid = await verifyPassword(password, user.passwordHash);

  if (!passwordValid) {
    const attempts = (user.lockedUntil && user.lockedUntil <= now ? 0 : user.failedLoginAttempts) + 1;
    const shouldLock = attempts >= MAX_FAILED_LOGINS;
    await prisma.user.update({
      where: { id: user.id },
      data: {
        failedLoginAttempts: shouldLock ? 0 : attempts,
        lockedUntil: shouldLock ? new Date(now.getTime() + LOCK_DURATION_MS) : null,
      },
    });
    if (shouldLock) {
      throw new ApiError(423, 'Account temporarily locked due to too many failed login attempts', {
        code: 'ACCOUNT_LOCKED',
        details: { retryAfterSeconds: Math.ceil(LOCK_DURATION_MS / 1000) },
      });
    }
    throw ApiError.unauthorized('Invalid email or password', {
      code: 'INVALID_CREDENTIALS',
      details: { attemptsRemaining: MAX_FAILED_LOGINS - attempts },
    });
  }

  if (user.status !== 'ACTIVE') {
    throw new ApiError(403, 'Your account has been suspended. Please contact support.', {
      code: 'ACCOUNT_SUSPENDED',
    });
  }

  const updatedUser = await prisma.user.update({
    where: { id: user.id },
    data: {
      failedLoginAttempts: 0,
      lockedUntil: null,
      lastLoginAt: now,
    },
  });

  const built = buildTokens(updatedUser, crypto.randomUUID());
  await persistRefreshToken(built, updatedUser.id, req);

  return tokenResponse(updatedUser, built);
}

export async function refresh({ refreshToken, req }) {
  if (!refreshToken) {
    throw ApiError.unauthorized('Refresh token is required', {
      code: 'MISSING_REFRESH_TOKEN',
    });
  }

  let payload;
  try {
    payload = verifyRefreshToken(refreshToken);
  } catch (error) {
    if (error?.name === 'TokenExpiredError') {
      throw ApiError.unauthorized('Refresh token has expired', {
        code: 'REFRESH_TOKEN_EXPIRED',
      });
    }
    throw ApiError.unauthorized('Invalid refresh token', {
      code: 'INVALID_REFRESH_TOKEN',
    });
  }

  const record = await prisma.refreshToken.findUnique({ where: { id: payload.jti } });
  if (!record) {
    throw ApiError.unauthorized('Invalid refresh token', { code: 'INVALID_REFRESH_TOKEN' });
  }

  const revokeFamily = async (familyId) => {
    await prisma.refreshToken.updateMany({
      where: { familyId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  };

  if (record.userId !== payload.sub || record.familyId !== payload.familyId) {
    await revokeFamily(record.familyId);
    throw ApiError.unauthorized('Invalid refresh token', { code: 'INVALID_REFRESH_TOKEN' });
  }

  if (record.revokedAt || record.tokenHash !== hashToken(refreshToken)) {
    // A rotated/revoked token is being replayed: revoke the whole family.
    await revokeFamily(record.familyId);
    throw ApiError.unauthorized('Refresh token reuse detected. Please log in again.', {
      code: 'REFRESH_TOKEN_REUSED',
    });
  }

  const now = new Date();
  if (record.expiresAt <= now) {
    await prisma.refreshToken.update({
      where: { id: record.id },
      data: { revokedAt: now },
    });
    throw ApiError.unauthorized('Refresh token has expired', {
      code: 'REFRESH_TOKEN_EXPIRED',
    });
  }

  const user = await prisma.user.findUnique({ where: { id: record.userId } });
  if (!user) {
    await revokeFamily(record.familyId);
    throw ApiError.unauthorized('Account no longer exists', { code: 'ACCOUNT_NOT_FOUND' });
  }
  if (user.status !== 'ACTIVE') {
    await revokeFamily(record.familyId);
    throw new ApiError(403, 'Your account has been suspended. Please contact support.', {
      code: 'ACCOUNT_SUSPENDED',
    });
  }

  const built = buildTokens(user, record.familyId);
  const meta = clientMeta(req);

  try {
    await prisma.$transaction(async (tx) => {
      const rotated = await tx.refreshToken.updateMany({
        where: { id: record.id, revokedAt: null },
        data: { revokedAt: now, replacedByHash: built.tokenHash },
      });
      if (rotated.count !== 1) {
        const conflict = new Error('Refresh token rotation conflict');
        conflict.code = 'ROTATION_CONFLICT';
        throw conflict;
      }
      await tx.refreshToken.create({
        data: {
          id: built.jti,
          userId: user.id,
          tokenHash: built.tokenHash,
          familyId: record.familyId,
          expiresAt: built.expiresAt,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
      });
    });
  } catch (error) {
    if (error?.code === 'ROTATION_CONFLICT') {
      await revokeFamily(record.familyId);
      throw ApiError.unauthorized('Refresh token reuse detected. Please log in again.', {
        code: 'REFRESH_TOKEN_REUSED',
      });
    }
    throw error;
  }

  return tokenResponse(user, built);
}

export async function logout({ refreshToken }) {
  if (!refreshToken) return;
  try {
    const payload = verifyRefreshToken(refreshToken);
    const didRevoke = await prisma.$transaction(async (tx) => {
      const revoked = await tx.refreshToken.updateMany({
        where: { id: payload.jti, userId: payload.sub, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      if (revoked.count === 1) {
        await tx.user.update({
          where: { id: payload.sub },
          data: { tokenVersion: { increment: 1 } },
        });
        return true;
      }
      return false;
    });
    if (didRevoke) disconnectUser(payload.sub);
  } catch {
    // Logging out with an invalid token is a no-op.
  }
}

export async function logoutAll(userId) {
  const revoked = await prisma.$transaction(async (tx) => {
    const result = await tx.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    await tx.user.update({
      where: { id: userId },
      data: { tokenVersion: { increment: 1 } },
    });
    return result;
  });
  disconnectUser(userId);
  return { revokedSessions: revoked.count };
}

export async function getMe(userId) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { salespersonProfile: true },
  });
  if (!user) throw ApiError.notFound('User not found');
  const { salespersonProfile, ...rest } = user;
  return {
    ...sanitizeUser(rest),
    salespersonProfile: salespersonProfile
      ? {
          ...salespersonProfile,
          commissionRate: salespersonProfile.commissionRate?.toString() ?? null,
        }
      : null,
  };
}

export async function updateProfile(userId, body) {
  const user = await prisma.user.update({
    where: { id: userId },
    data: {
      ...(body.fullName !== undefined ? { fullName: body.fullName } : {}),
      ...(body.phone !== undefined ? { phone: body.phone } : {}),
      ...(body.avatarUrl !== undefined ? { avatarUrl: body.avatarUrl } : {}),
    },
  });
  return sanitizeUser(user);
}

export async function changePassword(userId, { currentPassword, newPassword }) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw ApiError.notFound('User not found');

  const valid = await verifyPassword(currentPassword, user.passwordHash);
  if (!valid) {
    throw ApiError.badRequest('Current password is incorrect', {
      code: 'INVALID_CURRENT_PASSWORD',
    });
  }
  const same = await verifyPassword(newPassword, user.passwordHash);
  if (same) {
    throw ApiError.badRequest('New password must be different from the current password', {
      code: 'PASSWORD_REUSE',
    });
  }

  const passwordHash = await hashPassword(newPassword);
  await prisma.$transaction([
    prisma.user.update({
      where: { id: userId },
      data: { passwordHash, tokenVersion: { increment: 1 } },
    }),
    prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    }),
  ]);
  disconnectUser(userId);

  return { changed: true };
}
