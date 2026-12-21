import crypto from 'node:crypto';
import prisma from '../config/prisma.js';
import env from '../config/env.js';
import ApiError from '../utils/ApiError.js';
import { getPagination, buildMeta } from '../utils/pagination.js';
import { toMoney } from '../utils/pricing.js';
import { getPaymentProvider } from '../payments/index.js';
import { recordAudit } from './audit.service.js';
import { notify } from './notification.service.js';
import { emitToUser } from '../sockets/index.js';

export function serializeRefund(refund) {
  if (!refund) return null;
  return {
    id: refund.id,
    orderId: refund.orderId,
    paymentId: refund.paymentId,
    amount: Number(refund.amount),
    reason: refund.reason,
    status: refund.status,
    providerReference: refund.providerReference,
    processedById: refund.processedById,
    processedAt: refund.processedAt,
    createdAt: refund.createdAt,
    updatedAt: refund.updatedAt,
  };
}

/**
 * Creates a full refund request when a paid order is cancelled or otherwise
 * needs its captured payment returned. Runs inside the caller's transaction.
 */
export async function createSystemRefundForOrder(order, client, reason) {
  const payment = await client.payment.findFirst({
    where: { orderId: order.id, status: 'PAID' },
    orderBy: { createdAt: 'desc' },
  });
  if (!payment) return null;

  const existing = await client.refund.findFirst({
    where: {
      orderId: order.id,
      status: { in: ['PENDING', 'APPROVED', 'PROCESSING', 'PROCESSED'] },
    },
  });
  if (existing) return existing;

  return client.refund.create({
    data: {
      orderId: order.id,
      paymentId: payment.id,
      amount: payment.amount,
      reason,
      status: 'PENDING',
    },
  });
}

export async function createRefundByAdmin({ orderId, amount, reason, adminId, req }) {
  const outcome = await prisma.$transaction(async (tx) => {
    const orderRows = await tx.$queryRaw`
      SELECT "id" FROM "Order" WHERE "id" = ${orderId} FOR UPDATE
    `;
    if (!orderRows[0]) throw ApiError.notFound('Order not found');

    const order = await tx.order.findUnique({
      where: { id: orderId },
      include: { payments: { orderBy: { createdAt: 'desc' } } },
    });
    if (!order) throw ApiError.notFound('Order not found');

    const payment = order.payments.find((p) =>
      ['PAID', 'PARTIALLY_REFUNDED'].includes(p.status)
    );
    if (!payment) {
      throw ApiError.unprocessable('This order has no captured payment to refund', {
        code: 'NO_PAID_PAYMENT',
      });
    }

    const existingRefunds = await tx.refund.findMany({
      where: {
        paymentId: payment.id,
        status: { in: ['PENDING', 'APPROVED', 'PROCESSED', 'PROCESSING'] },
      },
      select: { amount: true },
    });
    const reserved = existingRefunds.reduce((sum, r) => sum + Number(r.amount), 0);
    const paidAmount = Number(payment.amount);
    const available = toMoney(paidAmount - reserved);

    if (available <= 0) {
      throw ApiError.conflict('This payment has already been fully refunded or has refunds pending', {
        code: 'ALREADY_FULLY_REFUNDED',
      });
    }

    const requested = amount !== undefined ? toMoney(amount) : available;
    if (requested <= 0) {
      throw ApiError.unprocessable('Refund amount must be greater than zero', {
        code: 'INVALID_REFUND_AMOUNT',
      });
    }
    if (requested - available > 0.005) {
      throw ApiError.unprocessable(`Refund exceeds the refundable amount of Rs ${available}`, {
        code: 'REFUND_EXCEEDS_PAID',
        details: { available },
      });
    }

    const refund = await tx.refund.create({
      data: {
        orderId: order.id,
        paymentId: payment.id,
        amount: requested,
        reason,
        status: 'PENDING',
      },
    });

    await recordAudit(
      {
        actorId: adminId,
        action: 'refund.created',
        entityType: 'Refund',
        entityId: refund.id,
        metadata: {
          orderId: order.id,
          orderNumber: order.orderNumber,
          amount: requested,
          reason,
        },
        req,
      },
      tx
    );

    return { refund, order };
  });

  await notify({
    userId: outcome.order.buyerId,
    type: 'REFUND_UPDATED',
    title: 'Refund request created',
    body: `A refund of Rs ${Number(outcome.refund.amount)} has been requested for order ${outcome.order.orderNumber}.`,
    data: { orderId: outcome.order.id, refundId: outcome.refund.id, status: 'PENDING' },
  });

  return serializeRefund(outcome.refund);
}

async function lockRefund(tx, refundId) {
  const rows = await tx.$queryRaw`
    SELECT "id" FROM "Refund" WHERE "id" = ${refundId} FOR UPDATE
  `;
  if (!rows[0]) return null;
  return tx.refund.findUnique({
    where: { id: refundId },
    include: { order: true, payment: true },
  });
}

export async function processRefundAction({ refundId, status, note, adminId, req }) {
  if (status === 'APPROVED' || status === 'REJECTED') {
    const outcome = await prisma.$transaction(async (tx) => {
      const refund = await lockRefund(tx, refundId);
      if (!refund) throw ApiError.notFound('Refund not found');
      if (['PROCESSED', 'REJECTED'].includes(refund.status)) {
        throw ApiError.conflict(`Refund is already finalized as ${refund.status}`, {
          code: 'REFUND_FINALIZED',
        });
      }
      if (refund.status === 'PROCESSING') {
        throw ApiError.conflict('This refund is currently being processed', {
          code: 'REFUND_PROCESSING',
        });
      }
      if (refund.status === status) {
        throw ApiError.conflict(`Refund is already ${status}`, { code: 'DUPLICATE_REFUND_ACTION' });
      }
      if (status === 'APPROVED' && refund.status !== 'PENDING') {
        throw ApiError.conflict('Only pending refunds can be approved', {
          code: 'INVALID_REFUND_TRANSITION',
        });
      }

      const data =
        status === 'APPROVED'
          ? { status: 'APPROVED' }
          : { status: 'REJECTED', processedById: adminId, processedAt: new Date() };
      const updated = await tx.refund.update({ where: { id: refund.id }, data });

      await recordAudit(
        {
          actorId: adminId,
          action: status === 'APPROVED' ? 'refund.approved' : 'refund.rejected',
          entityType: 'Refund',
          entityId: refund.id,
          metadata: { orderId: refund.orderId, amount: Number(refund.amount), note: note ?? null },
          req,
        },
        tx
      );

      return { updated, refund };
    });

    const { updated, refund } = outcome;
    if (status === 'APPROVED') {
      await notify({
        userId: refund.order.buyerId,
        type: 'REFUND_UPDATED',
        title: 'Refund approved',
        body: `Your refund of Rs ${Number(refund.amount)} for order ${refund.order.orderNumber} was approved and is being processed.`,
        data: { orderId: refund.orderId, refundId: refund.id, status: 'APPROVED' },
      });
    } else {
      await notify({
        userId: refund.order.buyerId,
        type: 'REFUND_UPDATED',
        title: 'Refund request rejected',
        body: `Your refund request for order ${refund.order.orderNumber} was rejected.${note ? ` Note: ${note}` : ''}`,
        data: { orderId: refund.orderId, refundId: refund.id, status: 'REJECTED' },
      });
    }
    return serializeRefund(updated);
  }

  // status === 'PROCESSED'
  const claimToken = crypto.randomUUID();
  const claimStartedAt = new Date();
  const staleBefore = new Date(claimStartedAt.getTime() - env.REFUND_PROCESSING_TIMEOUT_MS);
  const claim = await prisma.$transaction(async (tx) => {
    const refund = await lockRefund(tx, refundId);
    if (!refund) throw ApiError.notFound('Refund not found');
    if (['PROCESSED', 'REJECTED'].includes(refund.status)) {
      throw ApiError.conflict(`Refund is already finalized as ${refund.status}`, {
        code: 'REFUND_FINALIZED',
      });
    }

    let previousStatus;
    if (refund.status === 'PROCESSING') {
      // A crashed worker can leave a refund claimed. Only a claim older than
      // the lease timeout may be recovered; active workers keep 409.
      const leaseStartedAt = refund.processingStartedAt ?? refund.updatedAt;
      if (leaseStartedAt > staleBefore) {
        throw ApiError.conflict('This refund is already being processed', {
          code: 'REFUND_PROCESSING',
        });
      }
      previousStatus = refund.processingFromStatus ?? 'APPROVED';
    } else if (['PENDING', 'APPROVED'].includes(refund.status)) {
      previousStatus = refund.status;
    } else {
      throw ApiError.conflict(`Refund cannot be processed from ${refund.status}`, {
        code: 'INVALID_REFUND_TRANSITION',
      });
    }

    if (!refund.payment || !['PAID', 'PARTIALLY_REFUNDED'].includes(refund.payment.status)) {
      throw ApiError.conflict('The associated payment cannot be refunded in its current state', {
        code: 'PAYMENT_NOT_REFUNDABLE',
      });
    }

    // Claim the refund before calling the provider so approval, rejection,
    // duplicate processing and stale recovery cannot race with an in-flight
    // payout. The token fences finalization/release by the previous owner.
    await tx.refund.update({
      where: { id: refund.id },
      data: {
        status: 'PROCESSING',
        processingToken: claimToken,
        processingStartedAt: claimStartedAt,
        processingFromStatus: previousStatus,
      },
    });
    return { refund, previousStatus };
  });

  const { refund, previousStatus } = claim;
  const provider = getPaymentProvider(refund.payment.provider);

  async function releaseClaim() {
    await prisma.refund.updateMany({
      where: { id: refund.id, status: 'PROCESSING', processingToken: claimToken },
      data: {
        status: previousStatus,
        processingToken: null,
        processingStartedAt: null,
        processingFromStatus: null,
      },
    });
  }

  let result;
  try {
    // Providers must treat refund.id as an idempotency key.
    result = await provider.refund({
      refund,
      payment: refund.payment,
      order: refund.order,
    });
  } catch (error) {
    await releaseClaim();
    throw error;
  }
  if (!result?.success) {
    await releaseClaim();
    throw new ApiError(502, 'The payment provider could not process this refund', {
      code: 'REFUND_PROCESSING_FAILED',
    });
  }

  const outcome = await prisma.$transaction(async (tx) => {
    const current = await lockRefund(tx, refundId);
    if (!current) throw ApiError.notFound('Refund not found');
    if (current.status !== 'PROCESSING') {
      throw ApiError.conflict('Refund was changed by another request', {
        code: 'REFUND_PROCESSING_CONFLICT',
      });
    }

    await tx.$queryRaw`
      SELECT "id" FROM "Payment" WHERE "id" = ${current.paymentId} FOR UPDATE
    `;

    const changed = await tx.refund.updateMany({
      where: { id: current.id, status: 'PROCESSING', processingToken: claimToken },
      data: {
        status: 'PROCESSED',
        providerReference: result.providerReference ?? null,
        processedById: adminId,
        processedAt: new Date(),
        processingToken: null,
        processingStartedAt: null,
        processingFromStatus: null,
      },
    });
    if (changed.count === 0) {
      throw ApiError.conflict('Refund processing lease changed before finalization', {
        code: 'REFUND_PROCESSING_CONFLICT',
      });
    }

    const processed = await tx.refund.findMany({
      where: { paymentId: current.paymentId, status: 'PROCESSED' },
      select: { amount: true },
    });
    const processedTotal = processed.reduce((sum, r) => sum + Number(r.amount), 0);
    const paymentAmount = Number(current.payment.amount);
    const newPaymentStatus =
      processedTotal >= paymentAmount - 0.005 ? 'REFUNDED' : 'PARTIALLY_REFUNDED';

    await tx.payment.update({
      where: { id: current.paymentId },
      data: { status: newPaymentStatus },
    });

    const orderUpdate = { paymentStatus: newPaymentStatus };
    let orderStatusChanged = false;
    if (
      newPaymentStatus === 'REFUNDED' &&
      ['RETURNED', 'DISPUTED'].includes(current.order.status)
    ) {
      orderUpdate.status = 'REFUNDED';
      orderUpdate.completedAt = new Date();
      orderStatusChanged = true;
    }
    await tx.order.update({ where: { id: current.orderId }, data: orderUpdate });

    if (orderStatusChanged) {
      await tx.orderStatusHistory.create({
        data: {
          orderId: current.orderId,
          fromStatus: current.order.status,
          toStatus: 'REFUNDED',
          changedById: adminId,
          note: note || `Full refund processed (${result.providerReference ?? current.id})`,
        },
      });
    }

    await recordAudit(
      {
        actorId: adminId,
        action: 'refund.processed',
        entityType: 'Refund',
        entityId: current.id,
        metadata: {
          orderId: current.orderId,
          amount: Number(current.amount),
          provider: current.payment.provider,
          providerReference: result.providerReference ?? null,
          paymentStatus: newPaymentStatus,
        },
        req,
      },
      tx
    );

    return {
      refund: await tx.refund.findUnique({ where: { id: current.id } }),
      orderStatusChanged,
      newPaymentStatus,
      buyerId: current.order.buyerId,
      sellerId: current.order.sellerId,
      orderNumber: current.order.orderNumber,
    };
  });

  await notify({
    userId: outcome.buyerId,
    type: 'REFUND_UPDATED',
    title: 'Refund processed',
    body: `Your refund of Rs ${Number(refund.amount)} for order ${outcome.orderNumber} has been processed.`,
    data: { orderId: refund.orderId, refundId: refund.id, status: 'PROCESSED' },
  });
  emitToUser(outcome.buyerId, 'order:payment-updated', {
    orderId: refund.orderId,
    paymentStatus: outcome.newPaymentStatus,
  });
  if (outcome.orderStatusChanged) {
    emitToUser(outcome.buyerId, 'order:status-updated', {
      orderId: refund.orderId,
      status: 'REFUNDED',
    });
    emitToUser(outcome.sellerId, 'order:status-updated', {
      orderId: refund.orderId,
      status: 'REFUNDED',
    });
  }

  return serializeRefund(outcome.refund);
}

export async function listRefundsAdmin(query) {
  const { page, limit, skip, take } = getPagination(query);
  const where = {};
  if (query.status) where.status = query.status;
  if (query.orderId) where.orderId = query.orderId;

  const [items, total] = await prisma.$transaction([
    prisma.refund.findMany({
      where,
      include: {
        order: { select: { id: true, orderNumber: true, status: true, buyerId: true, sellerId: true } },
        payment: { select: { id: true, method: true, provider: true, status: true } },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take,
    }),
    prisma.refund.count({ where }),
  ]);

  return {
    items: items.map((refund) => ({
      ...serializeRefund(refund),
      order: refund.order,
      payment: refund.payment,
    })),
    meta: buildMeta({ page, limit, total }),
  };
}
