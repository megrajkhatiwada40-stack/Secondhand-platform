import crypto from 'node:crypto';
import { Prisma } from '@prisma/client';
import prisma from '../config/prisma.js';
import ApiError from '../utils/ApiError.js';
import { getPagination, buildMeta } from '../utils/pagination.js';
import { makeOrderNumber } from '../utils/slug.js';
import {
  calculateCommission,
  calculateDeliveryFee,
  toMoney,
} from '../utils/pricing.js';
import {
  BUYER_CANCELLABLE_STATUSES,
  BUYER_DELIVERY_CONFIRM_STATUSES,
  ORDER_TRANSITIONS,
  SELLER_TRANSITIONS,
} from '../constants/enums.js';
import { getSettings } from './settings.service.js';
import { getConfiguredOnlineProvider } from '../payments/index.js';
import { notify } from './notification.service.js';
import { emitToUser } from '../sockets/index.js';
import {
  serializePayment,
  createCodPaymentRecord,
  markCodPaymentPaid,
} from './payment.service.js';
import {
  serializeRefund,
  createSystemRefundForOrder,
} from './refund.service.js';
import { purchasabilityError } from './product.service.js';

export const orderInclude = {
  items: {
    orderBy: { createdAt: 'asc' },
    include: {
      product: {
        select: {
          id: true,
          slug: true,
          status: true,
          deletedAt: true,
          images: { where: { isPrimary: true }, take: 1, select: { url: true } },
        },
      },
      review: { select: { id: true, status: true, rating: true, comment: true, createdAt: true } },
    },
  },
  statusHistory: {
    orderBy: { createdAt: 'desc' },
    include: { changedBy: { select: { id: true, fullName: true, role: true } } },
  },
  payments: { orderBy: { createdAt: 'desc' } },
  refunds: { orderBy: { createdAt: 'desc' } },
  buyer: { select: { id: true, fullName: true, email: true, phone: true } },
  seller: {
    select: {
      id: true,
      fullName: true,
      email: true,
      phone: true,
      salespersonProfile: { select: { businessName: true, city: true } },
    },
  },
  cancelledBy: { select: { id: true, fullName: true } },
};

export function serializeOrder(order) {
  if (!order) return null;
  return {
    id: order.id,
    orderNumber: order.orderNumber,
    checkoutGroupId: order.checkoutGroupId,
    buyerId: order.buyerId,
    sellerId: order.sellerId,
    status: order.status,
    paymentMethod: order.paymentMethod,
    paymentStatus: order.paymentStatus,
    subtotal: Number(order.subtotal),
    deliveryFee: Number(order.deliveryFee),
    discount: Number(order.discount),
    total: Number(order.total),
    commissionRate: Number(order.commissionRate),
    commissionAmount: Number(order.commissionAmount),
    sellerEarning: Number(order.sellerEarning),
    shipping: {
      fullName: order.shippingFullName,
      phone: order.shippingPhone,
      line1: order.shippingLine1,
      line2: order.shippingLine2,
      city: order.shippingCity,
      state: order.shippingState,
      postalCode: order.shippingPostalCode,
      country: order.shippingCountry,
    },
    notes: order.notes,
    cancelReason: order.cancelReason,
    cancelledAt: order.cancelledAt,
    cancelledById: order.cancelledById,
    returnReason: order.returnReason,
    returnRequestedAt: order.returnRequestedAt,
    deliveredAt: order.deliveredAt,
    completedAt: order.completedAt,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
    items: order.items?.map((item) => ({
      id: item.id,
      productId: item.productId,
      titleSnapshot: item.titleSnapshot,
      priceSnapshot: Number(item.priceSnapshot),
      quantity: item.quantity,
      subtotal: Number(item.subtotal),
      conditionSnapshot: item.conditionSnapshot,
      imageSnapshot: item.imageSnapshot,
      product: item.product
        ? {
            id: item.product.id,
            slug: item.product.slug,
            status: item.product.status,
            image: item.product.images?.[0]?.url ?? null,
            deleted: Boolean(item.product.deletedAt),
          }
        : undefined,
      review: item.review ?? null,
    })),
    statusHistory: order.statusHistory?.map((entry) => ({
      id: entry.id,
      fromStatus: entry.fromStatus,
      toStatus: entry.toStatus,
      changedById: entry.changedById,
      changedBy: entry.changedBy,
      note: entry.note,
      createdAt: entry.createdAt,
    })),
    payments: order.payments?.map(serializePayment),
    refunds: order.refunds?.map(serializeRefund),
    buyer: order.buyer,
    seller: order.seller,
    cancelledBy: order.cancelledBy,
  };
}

function idempotencyRequestHash(payload) {
  return crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex');
}

// ---------------------------------------------------------------------------
// Checkout
// ---------------------------------------------------------------------------

const STALE_IDEMPOTENCY_KEY_MS = 2 * 60 * 1000;

export async function checkout(userId, { addressId, paymentMethod, notes, idempotencyKey }) {
  if (paymentMethod === 'ONLINE') getConfiguredOnlineProvider();

  const normalizedKey = idempotencyKey || null;
  const requestHash = idempotencyRequestHash({ addressId, paymentMethod, notes: notes ?? null });

  if (normalizedKey) {
    let record;
    try {
      record = await prisma.idempotencyKey.create({
        data: {
          userId,
          scope: 'checkout',
          key: normalizedKey,
          requestHash,
        },
      });
    } catch (error) {
      if (error?.code === 'P2002') {
        const existing = await prisma.idempotencyKey.findUnique({
          where: { userId_scope_key: { userId, scope: 'checkout', key: normalizedKey } },
        });
        if (!existing) throw error;
        if (existing.requestHash !== requestHash) {
          throw ApiError.conflict('This idempotency key was already used with a different checkout request', {
            code: 'IDEMPOTENCY_KEY_REUSED',
          });
        }
        if (existing.completedAt && existing.response) {
          return { replayed: true, response: existing.response };
        }
        const staleBefore = new Date(Date.now() - STALE_IDEMPOTENCY_KEY_MS);
        if (new Date(existing.createdAt).getTime() < staleBefore.getTime()) {
          const removed = await prisma.idempotencyKey.deleteMany({
            where: { id: existing.id, completedAt: null, createdAt: { lt: staleBefore } },
          });
          if (removed.count === 1) {
            return checkout(userId, {
              addressId,
              paymentMethod,
              notes,
              idempotencyKey: normalizedKey,
            });
          }
          const refreshed = await prisma.idempotencyKey.findUnique({ where: { id: existing.id } });
          if (refreshed?.completedAt && refreshed.response) {
            return { replayed: true, response: refreshed.response };
          }
        }
        throw ApiError.conflict('A checkout with this idempotency key is already in progress', {
          code: 'CHECKOUT_IN_PROGRESS',
        });
      }
      throw error;
    }

    try {
      const result = await performCheckout(userId, { addressId, paymentMethod, notes });
      await prisma.idempotencyKey.update({
        where: { id: record.id },
        data: { statusCode: 201, response: result, completedAt: new Date() },
      });
      return { replayed: false, response: result };
    } catch (error) {
      // Allow the client to retry after a failed checkout with the same key.
      await prisma.idempotencyKey.deleteMany({ where: { id: record.id } });
      throw error;
    }
  }

  const result = await performCheckout(userId, { addressId, paymentMethod, notes });
  return { replayed: false, response: result };
}

async function performCheckout(userId, { addressId, paymentMethod, notes }) {
  await getOrCreateCartForCheckout(userId);

  const committed = await prisma.$transaction(
    async (tx) => {
      // Serialize checkouts per cart so duplicate/concurrent requests cannot
      // both consume the same cart.
      const cartRows = await tx.$queryRaw`
        SELECT "id" FROM "Cart" WHERE "userId" = ${userId} FOR UPDATE
      `;
      const cart = cartRows[0]
        ? await tx.cart.findUnique({ where: { userId } })
        : await tx.cart.create({ data: { userId } });
      if (!cartRows[0]) {
        await tx.$queryRaw`SELECT "id" FROM "Cart" WHERE "id" = ${cart.id} FOR UPDATE`;
      }

      const cartItems = await tx.cartItem.findMany({
        where: { cartId: cart.id },
        orderBy: { createdAt: 'asc' },
        select: { id: true, productId: true, quantity: true },
      });
      if (cartItems.length === 0) {
        throw ApiError.unprocessable('Your cart is empty', { code: 'CART_EMPTY' });
      }

      const address = await tx.address.findFirst({ where: { id: addressId, userId } });
      if (!address) {
        throw ApiError.notFound('Delivery address not found', { code: 'ADDRESS_NOT_FOUND' });
      }

      // Lock product rows in deterministic order to prevent deadlocks and
      // overselling across concurrent checkouts.
      const productIds = [...new Set(cartItems.map((item) => item.productId))].sort();
      await tx.$queryRaw`
        SELECT "id" FROM "Product"
        WHERE "id" IN (${Prisma.join(productIds)})
        ORDER BY "id"
        FOR UPDATE
      `;

      const products = await tx.product.findMany({
        where: { id: { in: productIds } },
        include: {
          images: { where: { isPrimary: true }, take: 1, select: { url: true } },
          category: { select: { isActive: true } },
          seller: {
            select: {
              id: true,
              status: true,
              salespersonProfile: {
                select: { status: true, commissionRate: true, businessName: true },
              },
            },
          },
        },
      });
      const productMap = new Map(products.map((product) => [product.id, product]));

      // Validate every line against fresh, locked data before mutating.
      for (const item of cartItems) {
        const product = productMap.get(item.productId);
        const error = purchasabilityError(product, userId);
        if (error) {
          throw ApiError.unprocessable(
            product ? `${product.title}: ${error.message}` : 'A product in your cart is no longer available',
            { code: error.code || 'PRODUCT_UNAVAILABLE', details: { productId: item.productId } }
          );
        }
        if (item.quantity > product.stock) {
          throw ApiError.unprocessable(
            `Only ${product.stock} unit(s) of "${product.title}" are available`,
            {
              code: 'INSUFFICIENT_STOCK',
              details: {
                productId: product.id,
                availableStock: product.stock,
                requested: item.quantity,
              },
            }
          );
        }
      }

      const settings = await getSettings(tx);
      const checkoutGroupId = crypto.randomUUID();
      const orders = [];

      const groups = new Map();
      for (const item of cartItems) {
        const product = productMap.get(item.productId);
        if (!groups.has(product.sellerId)) groups.set(product.sellerId, []);
        groups.get(product.sellerId).push({ item, product });
      }

      for (const [sellerId, lines] of groups) {
        const sellerProfile = lines[0].product.seller.salespersonProfile;
        const subtotal = toMoney(
          lines.reduce((sum, { item, product }) => sum + Number(product.price) * item.quantity, 0)
        );
        const deliveryFee = calculateDeliveryFee(subtotal, settings);
        const discount = 0;
        const total = toMoney(subtotal + deliveryFee - discount);
        const commissionRate = Number(
          sellerProfile?.commissionRate ?? settings.commission_rate
        );
        const commissionAmount = calculateCommission(subtotal, commissionRate);
        const sellerEarning = toMoney(subtotal - commissionAmount);

        const order = await tx.order.create({
          data: {
            orderNumber: makeOrderNumber(),
            checkoutGroupId,
            buyerId: userId,
            sellerId,
            status: 'PENDING',
            paymentMethod,
            paymentStatus: 'PENDING',
            subtotal,
            deliveryFee,
            discount,
            total,
            commissionRate,
            commissionAmount,
            sellerEarning,
            shippingFullName: address.fullName,
            shippingPhone: address.phone,
            shippingLine1: address.line1,
            shippingLine2: address.line2,
            shippingCity: address.city,
            shippingState: address.state,
            shippingPostalCode: address.postalCode,
            shippingCountry: address.country,
            notes: notes || null,
            items: {
              create: lines.map(({ item, product }) => ({
                productId: product.id,
                titleSnapshot: product.title,
                priceSnapshot: product.price,
                quantity: item.quantity,
                subtotal: toMoney(Number(product.price) * item.quantity),
                conditionSnapshot: product.condition,
                imageSnapshot: product.images?.[0]?.url ?? null,
              })),
            },
            statusHistory: {
              create: {
                fromStatus: null,
                toStatus: 'PENDING',
                changedById: userId,
                note: 'Order placed',
              },
            },
          },
        });

        // Reserve inventory. Row locks are held, and the conditional update is
        // a second line of defence against overselling.
        for (const { item, product } of lines) {
          const reserved = await tx.product.updateMany({
            where: { id: product.id, stock: { gte: item.quantity } },
            data: {
              stock: { decrement: item.quantity },
              soldCount: { increment: item.quantity },
            },
          });
          if (reserved.count !== 1) {
            throw ApiError.conflict(`"${product.title}" just went out of stock. Please review your cart.`, {
              code: 'INSUFFICIENT_STOCK',
              details: { productId: product.id },
            });
          }
          const remaining = product.stock - item.quantity;
          if (remaining === 0) {
            await tx.product.update({
              where: { id: product.id },
              data: { status: 'SOLD', availability: false },
            });
          }
          product.stock = remaining;
        }

        if (paymentMethod === 'COD') {
          await createCodPaymentRecord(order, tx);
        }

        orders.push({ orderId: order.id, buyerId: userId, sellerId, orderNumber: order.orderNumber });
      }

      await tx.cartItem.deleteMany({ where: { cartId: cart.id } });

      const hydrated = await tx.order.findMany({
        where: { id: { in: orders.map((o) => o.orderId) } },
        include: orderInclude,
        orderBy: { createdAt: 'asc' },
      });

      return {
        checkoutGroupId,
        hydrated,
      };
    },
    { timeout: 20000, maxWait: 10000 }
  );

  const serializedOrders = committed.hydrated.map(serializeOrder);
  const response = {
    checkoutGroupId: committed.checkoutGroupId,
    orders: serializedOrders,
    summary: {
      orderCount: serializedOrders.length,
      subtotal: toMoney(serializedOrders.reduce((sum, order) => sum + order.subtotal, 0)),
      deliveryFee: toMoney(serializedOrders.reduce((sum, order) => sum + order.deliveryFee, 0)),
      discount: toMoney(serializedOrders.reduce((sum, order) => sum + order.discount, 0)),
      total: toMoney(serializedOrders.reduce((sum, order) => sum + order.total, 0)),
      paymentMethod,
    },
  };

  for (const order of committed.hydrated) {
    await notify({
      userId: order.sellerId,
      type: 'ORDER_CREATED',
      title: 'New order received',
      body: `You have a new order ${order.orderNumber} for Rs ${Number(order.total)}.`,
      data: { orderId: order.id, orderNumber: order.orderNumber },
    });
    await notify({
      userId: order.buyerId,
      type: 'ORDER_CREATED',
      title: 'Order placed',
      body: `Your order ${order.orderNumber} has been placed. Total: Rs ${Number(order.total)}.`,
      data: { orderId: order.id, orderNumber: order.orderNumber },
    });
    emitToUser(order.sellerId, 'order:created', { orderId: order.id, orderNumber: order.orderNumber });
    emitToUser(order.buyerId, 'order:created', { orderId: order.id, orderNumber: order.orderNumber });
  }

  return response;
}

async function getOrCreateCartForCheckout(userId) {
  const existing = await prisma.cart.findUnique({ where: { userId } });
  if (existing) return existing;
  return prisma.cart.upsert({ where: { userId }, create: { userId }, update: {} });
}

// ---------------------------------------------------------------------------
// Transitions
// ---------------------------------------------------------------------------

const STATUS_LABELS = {
  PENDING: 'Pending',
  CONFIRMED: 'Confirmed',
  PROCESSING: 'Processing',
  READY_FOR_SHIPMENT: 'Ready for shipment',
  SHIPPED: 'Shipped',
  OUT_FOR_DELIVERY: 'Out for delivery',
  DELIVERED: 'Delivered',
  CANCELLED: 'Cancelled',
  RETURN_REQUESTED: 'Return requested',
  RETURNED: 'Returned',
  REFUNDED: 'Refunded',
  DISPUTED: 'Disputed',
};

function assertTransitionAllowed(order, toStatus, actorRole) {
  if (order.status === toStatus) {
    throw ApiError.conflict(`Order is already ${toStatus}`, { code: 'DUPLICATE_STATUS_UPDATE' });
  }
  const allowed = ORDER_TRANSITIONS[order.status] || [];
  if (!allowed.includes(toStatus)) {
    throw ApiError.conflict(`Cannot change order status from ${order.status} to ${toStatus}`, {
      code: 'INVALID_ORDER_TRANSITION',
      details: { from: order.status, to: toStatus, allowed },
    });
  }

  if (actorRole === 'SELLER') {
    const sellerAllowed = SELLER_TRANSITIONS[order.status] || [];
    const sellerCanCancelPending = order.status === 'PENDING' && toStatus === 'CANCELLED';
    const sellerReturnDecision =
      order.status === 'RETURN_REQUESTED' && ['RETURNED', 'DELIVERED'].includes(toStatus);
    if (!sellerAllowed.includes(toStatus) && !sellerCanCancelPending && !sellerReturnDecision) {
      throw ApiError.forbidden(`Sellers cannot move an order from ${order.status} to ${toStatus}`, {
        code: 'SELLER_TRANSITION_FORBIDDEN',
      });
    }
  }

  if (actorRole === 'BUYER') {
    const buyerAllowed = [];
    if (BUYER_CANCELLABLE_STATUSES.includes(order.status) && toStatus === 'CANCELLED') {
      buyerAllowed.push('CANCELLED');
    }
    if (BUYER_DELIVERY_CONFIRM_STATUSES.includes(order.status) && toStatus === 'DELIVERED') {
      buyerAllowed.push('DELIVERED');
    }
    if (order.status === 'DELIVERED' && toStatus === 'RETURN_REQUESTED') {
      buyerAllowed.push('RETURN_REQUESTED');
    }
    if (
      [
        'PENDING',
        'CONFIRMED',
        'PROCESSING',
        'READY_FOR_SHIPMENT',
        'SHIPPED',
        'OUT_FOR_DELIVERY',
        'DELIVERED',
        'RETURN_REQUESTED',
      ].includes(order.status) &&
      toStatus === 'DISPUTED'
    ) {
      buyerAllowed.push('DISPUTED');
    }
    if (!buyerAllowed.includes(toStatus)) {
      throw ApiError.forbidden(`Buyers cannot move an order from ${order.status} to ${toStatus}`, {
        code: 'BUYER_TRANSITION_FORBIDDEN',
      });
    }
  }

  if (
    toStatus === 'DELIVERED' &&
    order.paymentMethod === 'ONLINE' &&
    order.paymentStatus !== 'PAID'
  ) {
    throw ApiError.conflict('Online payment must be completed before the order can be delivered', {
      code: 'PAYMENT_REQUIRED',
    });
  }

  if (toStatus === 'REFUNDED' && order.paymentStatus !== 'REFUNDED') {
    throw ApiError.conflict(
      'Use the refund workflow to process a refund before marking an order as refunded',
      { code: 'REFUND_WORKFLOW_REQUIRED' }
    );
  }
}

async function restockOrderItems(tx, items) {
  const quantities = new Map();
  for (const item of items) {
    quantities.set(item.productId, (quantities.get(item.productId) || 0) + item.quantity);
  }
  const productIds = [...quantities.keys()].sort();
  if (productIds.length === 0) return;

  // Lock products in the same deterministic order as checkout so concurrent
  // restocks and stock reservations cannot overwrite each other.
  await tx.$queryRaw`
    SELECT "id" FROM "Product"
    WHERE "id" IN (${Prisma.join(productIds)})
    ORDER BY "id"
    FOR UPDATE
  `;
  const products = await tx.product.findMany({ where: { id: { in: productIds } } });
  const productMap = new Map(products.map((product) => [product.id, product]));

  for (const productId of productIds) {
    const product = productMap.get(productId);
    if (!product || product.deletedAt) continue;

    const quantity = quantities.get(productId);
    const nextStock = product.stock + quantity;
    const nextSold = Math.max(0, product.soldCount - quantity);
    const data = { stock: nextStock, soldCount: nextSold };

    if (product.status === 'SOLD' && nextStock > 0) {
      data.status = 'APPROVED';
      data.availability = true;
    } else if (product.status === 'APPROVED' && nextStock > 0) {
      data.availability = true;
    }
    await tx.product.update({ where: { id: product.id }, data });
  }
}

async function applyTransition(tx, order, toStatus, { actorId, actorRole, note, reason }) {
  assertTransitionAllowed(order, toStatus, actorRole);

  const now = new Date();
  const data = { status: toStatus };
  let refundCreated = false;

  if (toStatus === 'CANCELLED') {
    data.cancelledAt = now;
    data.cancelledById = actorId;
    data.cancelReason = reason ?? note ?? null;
    await restockOrderItems(tx, order.items);
    if (order.paymentStatus === 'PAID') {
      const refund = await createSystemRefundForOrder(order, tx, 'Order cancelled');
      refundCreated = Boolean(refund);
    }
  }

  if (toStatus === 'RETURN_REQUESTED') {
    data.returnReason = reason ?? note ?? null;
    data.returnRequestedAt = now;
  }

  if (toStatus === 'DELIVERED') {
    data.deliveredAt = order.deliveredAt ?? now;
    data.completedAt = order.completedAt ?? now;
    if (order.paymentMethod === 'COD' && order.paymentStatus !== 'PAID') {
      await markCodPaymentPaid(order.id, tx);
      data.paymentStatus = 'PAID';
    }
  }

  if (toStatus === 'RETURNED') {
    await restockOrderItems(tx, order.items);
    if (order.paymentStatus === 'PAID') {
      const refund = await createSystemRefundForOrder(order, tx, 'Item returned and refund requested');
      refundCreated = Boolean(refund);
    }
  }

  if (toStatus === 'REFUNDED') {
    data.completedAt = order.completedAt ?? now;
  }

  const updated = await tx.order.update({
    where: { id: order.id },
    data: {
      ...data,
      statusHistory: {
        create: {
          fromStatus: order.status,
          toStatus,
          changedById: actorId,
          note: note ?? reason ?? null,
        },
      },
    },
    include: orderInclude,
  });

  return { order: updated, refundCreated };
}

async function notifyTransition(order, { toStatus, refundCreated }) {
  const label = STATUS_LABELS[toStatus] || toStatus;
  const type = toStatus === 'CANCELLED' ? 'ORDER_CANCELLED' : 'ORDER_STATUS_CHANGED';
  const extra =
    toStatus === 'CANCELLED' && order.cancelReason ? ` Reason: ${order.cancelReason}` : '';

  await notify({
    userId: order.buyerId,
    type,
    title: `Order ${label.toLowerCase()}`,
    body: `Your order ${order.orderNumber} is now ${label.toLowerCase()}.${extra}`,
    data: { orderId: order.id, status: toStatus },
  });
  await notify({
    userId: order.sellerId,
    type,
    title: `Order ${label.toLowerCase()}`,
    body: `Order ${order.orderNumber} is now ${label.toLowerCase()}.${extra}`,
    data: { orderId: order.id, status: toStatus },
  });
  if (refundCreated) {
    await notify({
      userId: order.buyerId,
      type: 'REFUND_UPDATED',
      title: 'Refund request created',
      body: `A refund request for order ${order.orderNumber} has been created and is pending review.`,
      data: { orderId: order.id, status: 'PENDING' },
    });
  }

  emitToUser(order.buyerId, 'order:status-updated', { orderId: order.id, status: toStatus });
  emitToUser(order.sellerId, 'order:status-updated', { orderId: order.id, status: toStatus });
}

async function lockOrder(tx, orderId) {
  const rows = await tx.$queryRaw`
    SELECT "id" FROM "Order" WHERE "id" = ${orderId} FOR UPDATE
  `;
  if (!rows[0]) return null;
  return tx.order.findUnique({
    where: { id: orderId },
    include: { items: true },
  });
}

async function runTransition({ orderId, toStatus, actorId, actorRole, note, reason, ownership }) {
  const result = await prisma.$transaction(
    async (tx) => {
      const order = await lockOrder(tx, orderId);
      if (!order) throw ApiError.notFound('Order not found');

      if (ownership === 'BUYER' && order.buyerId !== actorId) {
        throw ApiError.notFound('Order not found');
      }
      if (ownership === 'SELLER' && order.sellerId !== actorId) {
        throw ApiError.notFound('Order not found');
      }

      if (ownership === 'BUYER' && toStatus === 'CANCELLED') {
        if (!BUYER_CANCELLABLE_STATUSES.includes(order.status)) {
          throw ApiError.conflict(
            `Orders that are ${order.status} can no longer be cancelled`,
            { code: 'ORDER_NOT_CANCELLABLE', details: { status: order.status } }
          );
        }
      }
      if (ownership === 'BUYER' && toStatus === 'DELIVERED') {
        if (!BUYER_DELIVERY_CONFIRM_STATUSES.includes(order.status)) {
          throw ApiError.conflict(
            'You can only confirm delivery for shipped orders',
            { code: 'ORDER_NOT_CONFIRMABLE', details: { status: order.status } }
          );
        }
      }
      if (ownership === 'BUYER' && toStatus === 'RETURN_REQUESTED') {
        if (order.status !== 'DELIVERED') {
          throw ApiError.conflict('Only delivered orders can be returned', {
            code: 'ORDER_NOT_RETURNABLE',
            details: { status: order.status },
          });
        }
        const settings = await getSettings(tx);
        const windowDays = Number(settings.return_window_days);
        const deliveredAt = order.deliveredAt || order.completedAt;
        const windowMs = windowDays * 24 * 60 * 60 * 1000;
        if (!deliveredAt || (windowDays === 0 && Date.now() > new Date(deliveredAt).getTime()) ||
            Date.now() - new Date(deliveredAt).getTime() > windowMs) {
          throw ApiError.unprocessable(
            `The return window (${windowDays} day${windowDays === 1 ? '' : 's'}) has expired`,
            { code: 'RETURN_WINDOW_EXPIRED', details: { returnWindowDays: windowDays } }
          );
        }
      }

      return applyTransition(tx, order, toStatus, {
        actorId,
        actorRole,
        note,
        reason,
      });
    },
    { timeout: 15000, maxWait: 10000 }
  );

  await notifyTransition(result.order, { toStatus, refundCreated: result.refundCreated });
  return serializeOrder(result.order);
}

export async function updateOrderStatusBySeller(userId, orderId, { status, note }) {
  return runTransition({
    orderId,
    toStatus: status,
    actorId: userId,
    actorRole: 'SELLER',
    note,
    ownership: 'SELLER',
  });
}

export async function cancelOrderByBuyer(userId, orderId, { reason } = {}) {
  return runTransition({
    orderId,
    toStatus: 'CANCELLED',
    actorId: userId,
    actorRole: 'BUYER',
    reason: reason || 'Cancelled by buyer',
    ownership: 'BUYER',
  });
}

export async function confirmDeliveryByBuyer(userId, orderId) {
  return runTransition({
    orderId,
    toStatus: 'DELIVERED',
    actorId: userId,
    actorRole: 'BUYER',
    note: 'Delivery confirmed by buyer',
    ownership: 'BUYER',
  });
}

export async function requestReturnByBuyer(userId, orderId, { reason }) {
  return runTransition({
    orderId,
    toStatus: 'RETURN_REQUESTED',
    actorId: userId,
    actorRole: 'BUYER',
    reason,
    ownership: 'BUYER',
  });
}

export async function disputeOrderByBuyer(userId, orderId, { reason }) {
  return runTransition({
    orderId,
    toStatus: 'DISPUTED',
    actorId: userId,
    actorRole: 'BUYER',
    reason,
    ownership: 'BUYER',
  });
}

export async function updateOrderStatusByAdmin(adminId, orderId, { status, note }) {
  return runTransition({
    orderId,
    toStatus: status,
    actorId: adminId,
    actorRole: 'ADMIN',
    note,
    ownership: 'ADMIN',
  });
}

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

function orderListWhere(baseWhere, query) {
  const where = { ...baseWhere };
  if (query.status) where.status = query.status;
  if (query.paymentStatus) where.paymentStatus = query.paymentStatus;
  if (query.buyerId) where.buyerId = query.buyerId;
  if (query.sellerId) where.sellerId = query.sellerId;
  if (query.search) {
    where.OR = [{ orderNumber: { contains: query.search, mode: 'insensitive' } }];
  }
  return where;
}

export async function listBuyerOrders(userId, query) {
  const { page, limit, skip, take } = getPagination(query);
  const where = orderListWhere({ buyerId: userId }, { status: query.status, paymentStatus: query.paymentStatus, search: query.search });
  const [items, total] = await prisma.$transaction([
    prisma.order.findMany({
      where,
      include: orderInclude,
      orderBy: { createdAt: 'desc' },
      skip,
      take,
    }),
    prisma.order.count({ where }),
  ]);
  return { items: items.map(serializeOrder), meta: buildMeta({ page, limit, total }) };
}

export async function listSellerOrders(userId, query) {
  const { page, limit, skip, take } = getPagination(query);
  const where = orderListWhere({ sellerId: userId }, { status: query.status, search: query.search });
  const [items, total] = await prisma.$transaction([
    prisma.order.findMany({
      where,
      include: orderInclude,
      orderBy: { createdAt: 'desc' },
      skip,
      take,
    }),
    prisma.order.count({ where }),
  ]);
  return { items: items.map(serializeOrder), meta: buildMeta({ page, limit, total }) };
}

export async function listAdminOrders(query) {
  const { page, limit, skip, take } = getPagination(query);
  const where = orderListWhere(
    {},
    {
      status: query.status,
      paymentStatus: query.paymentStatus,
      buyerId: query.buyerId,
      sellerId: query.sellerId,
      search: query.search,
    }
  );
  const [items, total] = await prisma.$transaction([
    prisma.order.findMany({
      where,
      include: orderInclude,
      orderBy: { createdAt: 'desc' },
      skip,
      take,
    }),
    prisma.order.count({ where }),
  ]);
  return { items: items.map(serializeOrder), meta: buildMeta({ page, limit, total }) };
}

export async function getBuyerOrder(userId, orderId) {
  const order = await prisma.order.findFirst({
    where: { id: orderId, buyerId: userId },
    include: orderInclude,
  });
  if (!order) throw ApiError.notFound('Order not found');
  return serializeOrder(order);
}

export async function getSellerOrder(userId, orderId) {
  const order = await prisma.order.findFirst({
    where: { id: orderId, sellerId: userId },
    include: orderInclude,
  });
  if (!order) throw ApiError.notFound('Order not found');
  return serializeOrder(order);
}

export async function getAdminOrder(orderId) {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: orderInclude,
  });
  if (!order) throw ApiError.notFound('Order not found');
  return serializeOrder(order);
}
