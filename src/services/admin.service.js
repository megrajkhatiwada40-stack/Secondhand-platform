import prisma from '../config/prisma.js';
import ApiError from '../utils/ApiError.js';
import { getPagination, buildMeta } from '../utils/pagination.js';
import { recordAudit } from './audit.service.js';
import { notify } from './notification.service.js';
import { emitToUsers, disconnectUser } from '../sockets/index.js';
import { serializeSalespersonProfile } from './salesperson.service.js';

const adminUserSelect = {
  id: true,
  email: true,
  fullName: true,
  phone: true,
  avatarUrl: true,
  role: true,
  status: true,
  lastLoginAt: true,
  createdAt: true,
  updatedAt: true,
  salespersonProfile: {
    select: { id: true, businessName: true, city: true, status: true, approvedAt: true },
  },
};

// ---------------------------------------------------------------------------
// Users
// ---------------------------------------------------------------------------

export async function listUsers(query) {
  const { page, limit, skip, take } = getPagination(query);
  const where = {};
  if (query.role) where.role = query.role;
  if (query.status) where.status = query.status;
  if (query.search) {
    where.OR = [
      { email: { contains: query.search, mode: 'insensitive' } },
      { fullName: { contains: query.search, mode: 'insensitive' } },
      { phone: { contains: query.search, mode: 'insensitive' } },
    ];
  }

  const [items, total] = await prisma.$transaction([
    prisma.user.findMany({
      where,
      select: adminUserSelect,
      orderBy: { createdAt: 'desc' },
      skip,
      take,
    }),
    prisma.user.count({ where }),
  ]);
  return { items, meta: buildMeta({ page, limit, total }) };
}

export async function getUserById(id) {
  const user = await prisma.user.findUnique({
    where: { id },
    select: {
      ...adminUserSelect,
      salespersonProfile: true,
      _count: {
        select: {
          buyerOrders: true,
          sellerOrders: true,
          products: true,
          reviewsWritten: true,
        },
      },
    },
  });
  if (!user) throw ApiError.notFound('User not found');
  const { salespersonProfile, ...rest } = user;
  return {
    ...rest,
    salespersonProfile: salespersonProfile
      ? serializeSalespersonProfile(salespersonProfile, { includeDocuments: true })
      : null,
  };
}

export async function updateUserStatus(actorId, targetId, { status, reason }, req) {
  const target = await prisma.user.findUnique({ where: { id: targetId } });
  if (!target) throw ApiError.notFound('User not found');
  if (targetId === actorId) {
    throw ApiError.badRequest('You cannot change the status of your own account', {
      code: 'CANNOT_MODIFY_SELF',
    });
  }
  if (target.role === 'ADMIN') {
    throw ApiError.forbidden('Admin accounts cannot be suspended through this endpoint', {
      code: 'CANNOT_MODIFY_ADMIN',
    });
  }
  if (target.status === status) {
    throw ApiError.conflict(`User is already ${status}`, { code: 'DUPLICATE_STATUS_UPDATE' });
  }

  const updated = await prisma.$transaction(async (tx) => {
    const user = await tx.user.update({
      where: { id: targetId },
      data: {
        status,
        ...(status === 'SUSPENDED' ? { tokenVersion: { increment: 1 } } : {}),
      },
      select: adminUserSelect,
    });
    if (status === 'SUSPENDED') {
      await tx.refreshToken.updateMany({
        where: { userId: targetId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    await recordAudit(
      {
        actorId,
        action: status === 'SUSPENDED' ? 'user.suspended' : 'user.reactivated',
        entityType: 'User',
        entityId: targetId,
        metadata: { email: target.email, role: target.role, reason: reason ?? null },
        req,
      },
      tx
    );
    return user;
  });

  if (status === 'SUSPENDED') {
    disconnectUser(targetId);
    await notify({
      userId: targetId,
      type: 'ACCOUNT_SUSPENDED',
      title: 'Account suspended',
      body: `Your account has been suspended.${reason ? ` Reason: ${reason}` : ''} Please contact support.`,
      data: { reason: reason ?? null },
    });
  } else {
    await notify({
      userId: targetId,
      type: 'ACCOUNT_REACTIVATED',
      title: 'Account reactivated',
      body: 'Your account has been reactivated. You can sign in again.',
      data: {},
    });
  }

  return updated;
}

// ---------------------------------------------------------------------------
// Salespeople
// ---------------------------------------------------------------------------

const adminSalespersonInclude = {
  user: {
    select: {
      id: true,
      email: true,
      fullName: true,
      phone: true,
      avatarUrl: true,
      status: true,
      createdAt: true,
      lastLoginAt: true,
      _count: { select: { products: true } },
    },
  },
};

export async function listSalespeople(query) {
  const { page, limit, skip, take } = getPagination(query);
  const where = {};
  if (query.status) where.status = query.status;
  if (query.search) {
    where.OR = [
      { businessName: { contains: query.search, mode: 'insensitive' } },
      { city: { contains: query.search, mode: 'insensitive' } },
      { user: { email: { contains: query.search, mode: 'insensitive' } } },
      { user: { fullName: { contains: query.search, mode: 'insensitive' } } },
    ];
  }

  const [items, total] = await prisma.$transaction([
    prisma.salespersonProfile.findMany({
      where,
      include: adminSalespersonInclude,
      orderBy: { createdAt: 'desc' },
      skip,
      take,
    }),
    prisma.salespersonProfile.count({ where }),
  ]);

  return {
    items: items.map((profile) => serializeSalespersonProfile(profile, { includeDocuments: true, includeUser: true })),
    meta: buildMeta({ page, limit, total }),
  };
}

export async function getSalespersonById(profileId) {
  const profile = await prisma.salespersonProfile.findUnique({
    where: { id: profileId },
    include: adminSalespersonInclude,
  });
  if (!profile) throw ApiError.notFound('Salesperson application not found');
  return serializeSalespersonProfile(profile, { includeDocuments: true, includeUser: true });
}

export async function approveSalesperson(actorId, profileId, { commissionRate }, req) {
  const profile = await prisma.salespersonProfile.findUnique({
    where: { id: profileId },
    include: { user: { select: { id: true, status: true, email: true } } },
  });
  if (!profile) throw ApiError.notFound('Salesperson application not found');
  if (profile.status === 'APPROVED') {
    throw ApiError.conflict('Salesperson is already approved', { code: 'ALREADY_APPROVED' });
  }
  if (profile.status !== 'PENDING') {
    throw ApiError.conflict(`Only pending applications can be approved (current: ${profile.status})`, {
      code: 'INVALID_SALESPERSON_STATE',
    });
  }
  if (profile.user.status !== 'ACTIVE') {
    throw ApiError.conflict('Reactivate the user account before approving this salesperson', {
      code: 'USER_SUSPENDED',
    });
  }

  const updated = await prisma.$transaction(async (tx) => {
    const result = await tx.salespersonProfile.update({
      where: { id: profileId },
      data: {
        status: 'APPROVED',
        approvedAt: new Date(),
        approvedById: actorId,
        rejectionReason: null,
        suspensionReason: null,
        ...(commissionRate !== undefined ? { commissionRate } : {}),
      },
      include: adminSalespersonInclude,
    });
    await recordAudit(
      {
        actorId,
        action: 'salesperson.approved',
        entityType: 'SalespersonProfile',
        entityId: profileId,
        metadata: {
          userId: profile.userId,
          businessName: profile.businessName,
          ...(commissionRate !== undefined ? { commissionRate } : {}),
        },
        req,
      },
      tx
    );
    return result;
  });

  await notify({
    userId: profile.userId,
    type: 'ACCOUNT_APPROVED',
    title: 'Salesperson account approved',
    body: 'Your salesperson account has been approved. You can now list products for sale.',
    data: { salespersonProfileId: profileId },
  });

  return serializeSalespersonProfile(updated, { includeDocuments: true, includeUser: true });
}

export async function rejectSalesperson(actorId, profileId, { reason }, req) {
  const profile = await prisma.salespersonProfile.findUnique({ where: { id: profileId } });
  if (!profile) throw ApiError.notFound('Salesperson application not found');
  if (profile.status !== 'PENDING') {
    throw ApiError.conflict(`Only pending applications can be rejected (current: ${profile.status})`, {
      code: 'INVALID_SALESPERSON_STATE',
    });
  }

  const updated = await prisma.$transaction(async (tx) => {
    const result = await tx.salespersonProfile.update({
      where: { id: profileId },
      data: { status: 'REJECTED', rejectionReason: reason, suspensionReason: null },
      include: adminSalespersonInclude,
    });
    await recordAudit(
      {
        actorId,
        action: 'salesperson.rejected',
        entityType: 'SalespersonProfile',
        entityId: profileId,
        metadata: { userId: profile.userId, businessName: profile.businessName, reason },
        req,
      },
      tx
    );
    return result;
  });

  await notify({
    userId: profile.userId,
    type: 'ACCOUNT_REJECTED',
    title: 'Salesperson application rejected',
    body: `Your salesperson application was rejected. Reason: ${reason}`,
    data: { salespersonProfileId: profileId, reason },
  });

  return serializeSalespersonProfile(updated, { includeDocuments: true, includeUser: true });
}

export async function suspendSalesperson(actorId, profileId, { reason }, req) {
  const profile = await prisma.salespersonProfile.findUnique({ where: { id: profileId } });
  if (!profile) throw ApiError.notFound('Salesperson not found');
  if (profile.status === 'SUSPENDED') {
    throw ApiError.conflict('Salesperson is already suspended', { code: 'ALREADY_SUSPENDED' });
  }
  if (profile.status !== 'APPROVED') {
    throw ApiError.conflict(`Only approved salespeople can be suspended (current: ${profile.status})`, {
      code: 'INVALID_SALESPERSON_STATE',
    });
  }

  const updated = await prisma.$transaction(async (tx) => {
    const result = await tx.salespersonProfile.update({
      where: { id: profileId },
      data: { status: 'SUSPENDED', suspensionReason: reason },
      include: adminSalespersonInclude,
    });
    await tx.user.update({
      where: { id: profile.userId },
      data: { status: 'SUSPENDED', tokenVersion: { increment: 1 } },
    });
    await tx.refreshToken.updateMany({
      where: { userId: profile.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    await recordAudit(
      {
        actorId,
        action: 'salesperson.suspended',
        entityType: 'SalespersonProfile',
        entityId: profileId,
        metadata: { userId: profile.userId, businessName: profile.businessName, reason },
        req,
      },
      tx
    );
    return tx.salespersonProfile.findUnique({
      where: { id: profileId },
      include: adminSalespersonInclude,
    });
  });

  disconnectUser(profile.userId);
  await notify({
    userId: profile.userId,
    type: 'ACCOUNT_SUSPENDED',
    title: 'Salesperson account suspended',
    body: `Your salesperson account has been suspended. Reason: ${reason}`,
    data: { salespersonProfileId: profileId, reason },
  });

  return serializeSalespersonProfile(updated, { includeDocuments: true, includeUser: true });
}

export async function reactivateSalesperson(actorId, profileId, req) {
  const profile = await prisma.salespersonProfile.findUnique({
    where: { id: profileId },
    include: { user: { select: { id: true, status: true } } },
  });
  if (!profile) throw ApiError.notFound('Salesperson not found');
  if (profile.status !== 'SUSPENDED') {
    throw ApiError.conflict('Salesperson is not suspended', { code: 'NOT_SUSPENDED' });
  }

  const updated = await prisma.$transaction(async (tx) => {
    await tx.salespersonProfile.update({
      where: { id: profileId },
      data: { status: 'APPROVED', suspensionReason: null },
    });
    if (profile.user.status !== 'ACTIVE') {
      await tx.user.update({ where: { id: profile.userId }, data: { status: 'ACTIVE' } });
    }
    await recordAudit(
      {
        actorId,
        action: 'salesperson.reactivated',
        entityType: 'SalespersonProfile',
        entityId: profileId,
        metadata: { userId: profile.userId, businessName: profile.businessName },
        req,
      },
      tx
    );
    return tx.salespersonProfile.findUnique({
      where: { id: profileId },
      include: adminSalespersonInclude,
    });
  });

  await notify({
    userId: profile.userId,
    type: 'ACCOUNT_REACTIVATED',
    title: 'Salesperson account reactivated',
    body: 'Your salesperson account has been reactivated. Your listings are visible again.',
    data: { salespersonProfileId: profileId },
  });

  return serializeSalespersonProfile(updated, { includeDocuments: true, includeUser: true });
}

// ---------------------------------------------------------------------------
// Platform statistics
// ---------------------------------------------------------------------------

export async function getPlatformStats() {
  const [
    usersByRole,
    usersByStatus,
    salespeopleByStatus,
    productsByStatus,
    hiddenProducts,
    ordersByStatus,
    revenueAgg,
    paymentsByStatus,
    pendingRefundsAgg,
    processedRefundsAgg,
    pendingReviews,
    openReports,
    recentOrders,
    pendingSalespeople,
  ] = await Promise.all([
    prisma.user.groupBy({ by: ['role'], _count: { _all: true } }),
    prisma.user.groupBy({ by: ['status'], _count: { _all: true } }),
    prisma.salespersonProfile.groupBy({ by: ['status'], _count: { _all: true } }),
    prisma.product.groupBy({
      by: ['status'],
      where: { deletedAt: null },
      _count: { _all: true },
    }),
    prisma.product.count({ where: { deletedAt: null, isHidden: true } }),
    prisma.order.groupBy({ by: ['status'], _count: { _all: true } }),
    prisma.order.aggregate({
      where: { paymentStatus: 'PAID', status: { notIn: ['CANCELLED', 'REFUNDED'] } },
      _count: { _all: true },
      _sum: { total: true, subtotal: true, commissionAmount: true, sellerEarning: true, deliveryFee: true },
    }),
    prisma.payment.groupBy({ by: ['status'], _count: { _all: true } }),
    prisma.refund.aggregate({
      where: { status: { in: ['PENDING', 'APPROVED'] } },
      _count: { _all: true },
      _sum: { amount: true },
    }),
    prisma.refund.aggregate({
      where: { status: 'PROCESSED' },
      _count: { _all: true },
      _sum: { amount: true },
    }),
    prisma.review.count({ where: { status: 'PENDING' } }),
    prisma.report.count({ where: { status: { in: ['OPEN', 'REVIEWING'] } } }),
    prisma.order.findMany({
      orderBy: { createdAt: 'desc' },
      take: 5,
      select: {
        id: true,
        orderNumber: true,
        status: true,
        paymentStatus: true,
        total: true,
        createdAt: true,
        buyer: { select: { id: true, fullName: true } },
        seller: { select: { id: true, fullName: true } },
      },
    }),
    prisma.salespersonProfile.findMany({
      where: { status: 'PENDING' },
      orderBy: { createdAt: 'asc' },
      take: 5,
      select: {
        id: true,
        businessName: true,
        city: true,
        createdAt: true,
        user: { select: { id: true, fullName: true, email: true } },
      },
    }),
  ]);

  const map = (rows, key = 'status') =>
    Object.fromEntries(rows.map((row) => [row[key], row._count._all]));

  const sum = (value) => (value == null ? 0 : Number(value));

  return {
    users: {
      total: Object.values(map(usersByRole, 'role')).reduce((a, b) => a + b, 0),
      byRole: map(usersByRole, 'role'),
      byStatus: map(usersByStatus),
    },
    salespeople: {
      byStatus: map(salespeopleByStatus),
      pendingApplications: (map(salespeopleByStatus).PENDING ?? 0),
    },
    products: {
      total: Object.values(map(productsByStatus)).reduce((a, b) => a + b, 0),
      byStatus: map(productsByStatus),
      hidden: hiddenProducts,
    },
    orders: {
      total: Object.values(map(ordersByStatus)).reduce((a, b) => a + b, 0),
      byStatus: map(ordersByStatus),
      pendingDeliveryOrDispute: (map(ordersByStatus).DISPUTED ?? 0) + (map(ordersByStatus).RETURN_REQUESTED ?? 0),
    },
    revenue: {
      paidOrders: revenueAgg._count._all,
      grossRevenue: sum(revenueAgg._sum.total),
      productSales: sum(revenueAgg._sum.subtotal),
      deliveryFees: sum(revenueAgg._sum.deliveryFee),
      commissionEarned: sum(revenueAgg._sum.commissionAmount),
      sellerEarnings: sum(revenueAgg._sum.sellerEarning),
    },
    payments: {
      byStatus: map(paymentsByStatus),
    },
    refunds: {
      pendingCount: pendingRefundsAgg._count._all,
      pendingAmount: sum(pendingRefundsAgg._sum.amount),
      processedCount: processedRefundsAgg._count._all,
      processedAmount: sum(processedRefundsAgg._sum.amount),
    },
    moderation: {
      pendingProducts: map(productsByStatus).PENDING ?? 0,
      pendingReviews,
      openReports,
    },
    recentOrders: recentOrders.map((order) => ({ ...order, total: Number(order.total) })),
    pendingSalespeople,
  };
}

// ---------------------------------------------------------------------------
// Announcements & audit
// ---------------------------------------------------------------------------

export async function createAnnouncement(adminId, { title, body, audience = 'ALL' }, req) {
  const where = { status: 'ACTIVE' };
  if (audience === 'USER' || audience === 'SALESPERSON') where.role = audience;

  const users = await prisma.user.findMany({ where, select: { id: true } });
  const ids = users.map((user) => user.id);
  if (ids.length === 0) return { sent: 0, audience, title };

  await prisma.notification.createMany({
    data: ids.map((userId) => ({
      userId,
      type: 'ADMIN_ANNOUNCEMENT',
      title,
      body,
    })),
  });
  emitToUsers(ids, 'notification:new', { type: 'ADMIN_ANNOUNCEMENT', title, body });

  await recordAudit({
    actorId: adminId,
    action: 'announcement.sent',
    entityType: 'Announcement',
    entityId: null,
    metadata: { title, audience, recipients: ids.length },
    req,
  });

  return { sent: ids.length, audience, title };
}

export async function listAuditLogs(query) {
  const { page, limit, skip, take } = getPagination(query);
  const where = {};
  if (query.actorId) where.actorId = query.actorId;
  if (query.action) where.action = { contains: query.action, mode: 'insensitive' };
  if (query.entityType) where.entityType = { contains: query.entityType, mode: 'insensitive' };
  if (query.entityId) where.entityId = query.entityId;
  if (query.from || query.to) {
    where.createdAt = {
      ...(query.from ? { gte: new Date(query.from) } : {}),
      ...(query.to ? { lte: new Date(query.to) } : {}),
    };
  }

  const [items, total] = await prisma.$transaction([
    prisma.auditLog.findMany({
      where,
      include: { actor: { select: { id: true, fullName: true, email: true, role: true } } },
      orderBy: { createdAt: 'desc' },
      skip,
      take,
    }),
    prisma.auditLog.count({ where }),
  ]);

  return { items, meta: buildMeta({ page, limit, total }) };
}
