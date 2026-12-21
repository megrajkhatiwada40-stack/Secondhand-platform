import prisma from '../config/prisma.js';
import ApiError from '../utils/ApiError.js';
import { notify } from './notification.service.js';
import { getPaymentProvider, getConfiguredOnlineProvider } from '../payments/index.js';
import { emitToUser } from '../sockets/index.js';

export function serializePayment(payment) {
  if (!payment) return null;
  return {
    id: payment.id,
    orderId: payment.orderId,
    method: payment.method,
    provider: payment.provider,
    status: payment.status,
    amount: Number(payment.amount),
    providerReference: payment.providerReference,
    failureReason: payment.failureReason,
    paidAt: payment.paidAt,
    createdAt: payment.createdAt,
    updatedAt: payment.updatedAt,
    ...(payment.rawPayload && typeof payment.rawPayload.redirectUrl === 'string'
      ? { redirectUrl: payment.rawPayload.redirectUrl }
      : {}),
  };
}

export async function createCodPaymentRecord(order, client = prisma) {
  return client.payment.create({
    data: {
      orderId: order.id,
      method: 'COD',
      provider: 'COD',
      status: 'PENDING',
      amount: order.total,
      providerReference: `COD-${order.orderNumber}`,
      initiatedById: order.buyerId,
    },
  });
}

export async function markCodPaymentPaid(orderId, client = prisma) {
  const payment = await client.payment.findFirst({
    where: { orderId, method: 'COD' },
    orderBy: { createdAt: 'desc' },
  });
  if (!payment) return null;
  if (payment.status === 'PAID') return payment;
  if (payment.status !== 'PENDING') return payment;
  return client.payment.update({
    where: { id: payment.id },
    data: { status: 'PAID', paidAt: new Date() },
  });
}

const STALE_PAYMENT_INITIATION_MS = 2 * 60 * 1000;

export async function initiateOnlinePayment(userId, orderId) {
  const provider = getConfiguredOnlineProvider();

  const prepared = await prisma.$transaction(
    async (tx) => {
      // Serialize session creation per order so concurrent requests cannot
      // create multiple pending payment sessions.
      const locked = await tx.$queryRaw`
        SELECT "id" FROM "Order" WHERE "id" = ${orderId} FOR UPDATE
      `;
      if (!locked[0]) throw ApiError.notFound('Order not found');

      const order = await tx.order.findUnique({ where: { id: orderId } });
      if (!order || order.buyerId !== userId) throw ApiError.notFound('Order not found');
      if (order.paymentMethod !== 'ONLINE') {
        throw ApiError.unprocessable('This order is set to Cash on Delivery', {
          code: 'ORDER_NOT_ONLINE_PAYMENT',
        });
      }
      if (order.paymentStatus === 'PAID') {
        throw ApiError.conflict('This order has already been paid', { code: 'ORDER_ALREADY_PAID' });
      }
      if (!['PENDING', 'CONFIRMED'].includes(order.status)) {
        throw ApiError.conflict(`Order cannot be paid in ${order.status} state`, {
          code: 'INVALID_ORDER_STATE',
        });
      }

      const existing = await tx.payment.findFirst({
        where: {
          orderId,
          method: 'ONLINE',
          provider: provider.name,
          status: 'PENDING',
        },
        orderBy: { createdAt: 'desc' },
      });
      if (existing) {
        if (existing.rawPayload && typeof existing.rawPayload.redirectUrl === 'string') {
          return { reused: true, payment: existing };
        }
        const ageMs = Date.now() - new Date(existing.createdAt).getTime();
        if (ageMs < STALE_PAYMENT_INITIATION_MS) {
          throw ApiError.conflict('A payment session for this order is already being initiated', {
            code: 'PAYMENT_INITIATION_IN_PROGRESS',
          });
        }
        await tx.payment.updateMany({
          where: { id: existing.id, status: 'PENDING' },
          data: {
            status: 'FAILED',
            failureReason: 'Payment initiation timed out before receiving a provider reference',
          },
        });
      }

      const payment = await tx.payment.create({
        data: {
          orderId,
          method: 'ONLINE',
          provider: provider.name,
          status: 'PENDING',
          amount: order.total,
          initiatedById: userId,
        },
      });
      return { reused: false, order, payment };
    },
    { timeout: 10000, maxWait: 10000 }
  );

  if (prepared.reused) {
    return { ...serializePayment(prepared.payment), reused: true };
  }

  const { order, payment } = prepared;
  let initiation;
  try {
    initiation = await provider.initiatePayment({ order, payment });
  } catch (error) {
    await prisma.payment.updateMany({
      where: { id: payment.id, status: 'PENDING' },
      data: {
        status: 'FAILED',
        failureReason: 'Payment provider could not be reached',
      },
    });
    await notify({
      userId,
      type: 'PAYMENT_FAILED',
      title: 'Payment could not be started',
      body: `We could not start the online payment for order ${order.orderNumber}. Please try again.`,
      data: { orderId, paymentId: payment.id },
    });
    throw new ApiError(502, 'Could not initiate payment with the provider. Please try again.', {
      code: 'PAYMENT_INITIATION_FAILED',
    });
  }

  if (!initiation?.providerReference) {
    await prisma.payment.updateMany({
      where: { id: payment.id, status: 'PENDING' },
      data: { status: 'FAILED', failureReason: 'Provider returned no reference' },
    });
    throw new ApiError(502, 'Payment provider returned an invalid response', {
      code: 'PAYMENT_INITIATION_FAILED',
    });
  }

  const updated = await prisma.$transaction(async (tx) => {
    const changed = await tx.payment.updateMany({
      where: { id: payment.id, status: 'PENDING', providerReference: null },
      data: {
        providerReference: initiation.providerReference,
        status: initiation.status === 'PAID' ? 'PAID' : 'PENDING',
        paidAt: initiation.status === 'PAID' ? new Date() : null,
        rawPayload: {
          redirectUrl: initiation.redirectUrl ?? null,
          ...(initiation.raw || {}),
        },
      },
    });
    if (changed.count !== 1) {
      throw ApiError.conflict('Payment initiation was superseded by another request', {
        code: 'PAYMENT_INITIATION_SUPERSEDED',
      });
    }
    if (initiation.status === 'PAID') {
      await tx.order.update({ where: { id: orderId }, data: { paymentStatus: 'PAID' } });
    }
    return tx.payment.findUnique({ where: { id: payment.id } });
  });

  return serializePayment(updated);
}

/**
 * Processes a signed provider webhook idempotently. Duplicate events (same
 * provider + eventId) and repeated transitions on an already-final payment
 * are acknowledged without side effects.
 */
export async function handlePaymentWebhook(providerName, { rawBody, headers, body }) {
  const provider = getPaymentProvider(providerName);
  provider.verifyWebhook({ rawBody, headers, body });
  const event = provider.parseWebhook({ rawBody, headers, body });
  const providerEnum = provider.name;

  let outcome;
  try {
    outcome = await prisma.$transaction(async (tx) => {
      // Unique(provider, eventId) makes event processing idempotent.
      const webhookEvent = await tx.webhookEvent.create({
        data: {
          provider: providerEnum,
          eventId: event.eventId,
          payload: event.raw ?? {},
        },
      });

      const payment = await tx.payment.findUnique({
        where: { providerReference: event.providerReference },
        include: { order: true },
      });

      if (!payment) {
        return { received: true, processed: false, reason: 'PAYMENT_NOT_FOUND', eventId: webhookEvent.id };
      }
      if (payment.provider !== providerEnum) {
        return { received: true, processed: false, reason: 'PROVIDER_MISMATCH', eventId: webhookEvent.id };
      }
      if (['PAID', 'REFUNDED', 'PARTIALLY_REFUNDED'].includes(payment.status)) {
        return {
          received: true,
          processed: false,
          alreadyProcessed: true,
          paymentId: payment.id,
          orderId: payment.orderId,
          eventId: webhookEvent.id,
        };
      }
      if (event.status === 'PENDING') {
        return {
          received: true,
          processed: false,
          reason: 'PENDING_ACKNOWLEDGED',
          paymentId: payment.id,
          eventId: webhookEvent.id,
        };
      }

      if (event.status === 'PAID') {
        if (
          event.amount !== undefined &&
          Math.abs(Number(payment.amount) - Number(event.amount)) > 0.01
        ) {
          throw ApiError.badRequest('Webhook amount does not match the payment amount', {
            code: 'PAYMENT_AMOUNT_MISMATCH',
          });
        }

        const changed = await tx.payment.updateMany({
          where: { id: payment.id, status: 'PENDING' },
          data: {
            status: 'PAID',
            paidAt: new Date(),
            failureReason: null,
            rawPayload: event.raw ?? undefined,
          },
        });
        if (changed.count === 0) {
          return {
            received: true,
            processed: false,
            alreadyProcessed: true,
            paymentId: payment.id,
            orderId: payment.orderId,
            eventId: webhookEvent.id,
          };
        }

        // A successful payment supersedes any other pending attempts.
        await tx.payment.updateMany({
          where: { orderId: payment.orderId, id: { not: payment.id }, status: 'PENDING' },
          data: { status: 'FAILED', failureReason: 'Superseded by a successful payment' },
        });
        await tx.order.update({
          where: { id: payment.orderId },
          data: { paymentStatus: 'PAID' },
        });

        return {
          received: true,
          processed: true,
          paymentId: payment.id,
          orderId: payment.orderId,
          orderNumber: payment.order.orderNumber,
          buyerId: payment.order.buyerId,
          sellerId: payment.order.sellerId,
          amount: Number(payment.amount),
          eventId: webhookEvent.id,
        };
      }

      // event.status === 'FAILED'
      const changed = await tx.payment.updateMany({
        where: { id: payment.id, status: 'PENDING' },
        data: {
          status: 'FAILED',
          failureReason: event.failureReason || 'Payment failed',
          rawPayload: event.raw ?? undefined,
        },
      });
      if (changed.count === 0) {
        return {
          received: true,
          processed: false,
          alreadyProcessed: true,
          paymentId: payment.id,
          orderId: payment.orderId,
          eventId: webhookEvent.id,
        };
      }

      const paidCount = await tx.payment.count({
        where: { orderId: payment.orderId, status: 'PAID' },
      });
      if (paidCount === 0) {
        await tx.order.update({
          where: { id: payment.orderId },
          data: { paymentStatus: 'FAILED' },
        });
      }

      return {
        received: true,
        processed: true,
        failed: true,
        paymentId: payment.id,
        orderId: payment.orderId,
        orderNumber: payment.order.orderNumber,
        buyerId: payment.order.buyerId,
        sellerId: payment.order.sellerId,
        reason: event.failureReason || 'Payment failed',
        eventId: webhookEvent.id,
      };
    });
  } catch (error) {
    if (error?.code === 'P2002') {
      return { received: true, duplicate: true, processed: false };
    }
    throw error;
  }

  if (outcome.processed && outcome.paymentId) {
    if (outcome.failed) {
      await notify({
        userId: outcome.buyerId,
        type: 'PAYMENT_FAILED',
        title: 'Payment failed',
        body: `The payment for order ${outcome.orderNumber} failed. Reason: ${outcome.reason}`,
        data: { orderId: outcome.orderId, paymentId: outcome.paymentId },
      });
      emitToUser(outcome.buyerId, 'order:payment-updated', {
        orderId: outcome.orderId,
        paymentStatus: 'FAILED',
      });
    } else {
      await notify({
        userId: outcome.buyerId,
        type: 'PAYMENT_RECEIVED',
        title: 'Payment received',
        body: `We received your payment of Rs ${outcome.amount} for order ${outcome.orderNumber}.`,
        data: { orderId: outcome.orderId, paymentId: outcome.paymentId },
      });
      await notify({
        userId: outcome.sellerId,
        type: 'PAYMENT_RECEIVED',
        title: 'Order paid online',
        body: `Order ${outcome.orderNumber} has been paid online. You can now process it.`,
        data: { orderId: outcome.orderId, paymentId: outcome.paymentId },
      });
      emitToUser(outcome.buyerId, 'order:payment-updated', {
        orderId: outcome.orderId,
        paymentStatus: 'PAID',
      });
      emitToUser(outcome.sellerId, 'order:payment-updated', {
        orderId: outcome.orderId,
        paymentStatus: 'PAID',
      });
    }
  }

  return outcome;
}

export async function listOrderPayments(user, orderId) {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: { id: true, buyerId: true, sellerId: true },
  });
  if (!order) throw ApiError.notFound('Order not found');
  const canView =
    user.role === 'ADMIN' || order.buyerId === user.id || order.sellerId === user.id;
  if (!canView) throw ApiError.notFound('Order not found');

  const payments = await prisma.payment.findMany({
    where: { orderId },
    orderBy: { createdAt: 'desc' },
  });
  return payments.map(serializePayment);
}
