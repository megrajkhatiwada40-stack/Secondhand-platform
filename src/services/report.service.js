import prisma from '../config/prisma.js';
import ApiError from '../utils/ApiError.js';
import { getPagination, buildMeta } from '../utils/pagination.js';
import { recordAudit } from './audit.service.js';
import { notify } from './notification.service.js';

export function serializeReport(report) {
  if (!report) return null;
  return {
    id: report.id,
    reporterId: report.reporterId,
    targetType: report.targetType,
    targetId: report.targetId,
    productId: report.productId,
    reportedUserId: report.reportedUserId,
    orderId: report.orderId,
    reason: report.reason,
    description: report.description,
    status: report.status,
    resolvedById: report.resolvedById,
    resolutionNote: report.resolutionNote,
    resolvedAt: report.resolvedAt,
    createdAt: report.createdAt,
    updatedAt: report.updatedAt,
    ...(report.reporter ? { reporter: report.reporter } : {}),
    ...(report.resolvedBy ? { resolvedBy: report.resolvedBy } : {}),
  };
}

export async function createReport(reporterId, { targetType, targetId, reason, description }) {
  const data = {
    reporterId,
    targetType,
    targetId,
    reason,
    description: description || null,
    status: 'OPEN',
  };

  if (targetType === 'PRODUCT') {
    const product = await prisma.product.findFirst({
      where: { id: targetId, deletedAt: null },
      select: { id: true, sellerId: true },
    });
    if (!product) throw ApiError.notFound('Reported product not found');
    if (product.sellerId === reporterId) {
      throw ApiError.badRequest('You cannot report your own product', {
        code: 'CANNOT_REPORT_OWN_PRODUCT',
      });
    }
    data.productId = product.id;
    data.reportedUserId = product.sellerId;
  } else if (targetType === 'SALESPERSON') {
    const user = await prisma.user.findFirst({
      where: { id: targetId, role: 'SALESPERSON' },
      select: { id: true },
    });
    if (!user) throw ApiError.notFound('Reported salesperson not found');
    if (targetId === reporterId) {
      throw ApiError.badRequest('You cannot report yourself', { code: 'CANNOT_REPORT_SELF' });
    }
    data.reportedUserId = targetId;
  } else if (targetType === 'USER') {
    const user = await prisma.user.findUnique({ where: { id: targetId }, select: { id: true } });
    if (!user) throw ApiError.notFound('Reported user not found');
    if (targetId === reporterId) {
      throw ApiError.badRequest('You cannot report yourself', { code: 'CANNOT_REPORT_SELF' });
    }
    data.reportedUserId = targetId;
  } else if (targetType === 'ORDER') {
    const order = await prisma.order.findUnique({
      where: { id: targetId },
      select: { id: true, buyerId: true, sellerId: true },
    });
    if (!order || (order.buyerId !== reporterId && order.sellerId !== reporterId)) {
      throw ApiError.notFound('Reported order not found');
    }
    data.orderId = order.id;
    data.reportedUserId = order.buyerId === reporterId ? order.sellerId : order.buyerId;
  }

  const duplicate = await prisma.report.findFirst({
    where: {
      reporterId,
      targetType,
      targetId,
      status: { in: ['OPEN', 'REVIEWING'] },
    },
    select: { id: true },
  });
  if (duplicate) {
    throw ApiError.conflict('You already have an open report for this item', {
      code: 'DUPLICATE_REPORT',
    });
  }

  const report = await prisma.report.create({
    data,
    include: { reporter: { select: { id: true, fullName: true, email: true } } },
  });
  return serializeReport(report);
}

export async function listMyReports(userId, query) {
  const { page, limit, skip, take } = getPagination(query);
  const where = { reporterId: userId };
  const [items, total] = await prisma.$transaction([
    prisma.report.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip,
      take,
    }),
    prisma.report.count({ where }),
  ]);
  return { items: items.map(serializeReport), meta: buildMeta({ page, limit, total }) };
}

export async function listAdminReports(query) {
  const { page, limit, skip, take } = getPagination(query);
  const where = {};
  if (query.status) where.status = query.status;
  if (query.targetType) where.targetType = query.targetType;

  const [items, total] = await prisma.$transaction([
    prisma.report.findMany({
      where,
      include: {
        reporter: { select: { id: true, fullName: true, email: true } },
        resolvedBy: { select: { id: true, fullName: true, email: true } },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take,
    }),
    prisma.report.count({ where }),
  ]);

  return { items: items.map(serializeReport), meta: buildMeta({ page, limit, total }) };
}

export async function updateReportByAdmin(adminId, reportId, { status, resolutionNote }, req) {
  const report = await prisma.report.findUnique({
    where: { id: reportId },
    include: { reporter: { select: { id: true, fullName: true, email: true } } },
  });
  if (!report) throw ApiError.notFound('Report not found');
  if (report.status === status) {
    throw ApiError.conflict(`Report is already ${status}`, { code: 'DUPLICATE_REPORT_UPDATE' });
  }
  if (['RESOLVED', 'DISMISSED'].includes(report.status)) {
    throw ApiError.conflict('Resolved or dismissed reports cannot be changed', {
      code: 'REPORT_FINALIZED',
    });
  }

  const finalizing = ['RESOLVED', 'DISMISSED'].includes(status);
  const updated = await prisma.report.update({
    where: { id: reportId },
    data: {
      status,
      resolvedById: finalizing ? adminId : null,
      resolvedAt: finalizing ? new Date() : null,
      resolutionNote: finalizing ? (resolutionNote ?? null) : null,
    },
    include: {
      reporter: { select: { id: true, fullName: true, email: true } },
      resolvedBy: { select: { id: true, fullName: true, email: true } },
    },
  });

  await recordAudit({
    actorId: adminId,
    action: 'report.updated',
    entityType: 'Report',
    entityId: report.id,
    metadata: {
      fromStatus: report.status,
      toStatus: status,
      targetType: report.targetType,
      targetId: report.targetId,
      resolutionNote: resolutionNote ?? null,
    },
    req,
  });

  await notify({
    userId: report.reporterId,
    type: 'REPORT_UPDATED',
    title: 'Report updated',
    body: `Your report has been marked ${status.toLowerCase()}.${resolutionNote ? ` Note: ${resolutionNote}` : ''}`,
    data: { reportId: report.id, status },
  });

  return serializeReport(updated);
}
