import prisma from '../config/prisma.js';
import ApiError from '../utils/ApiError.js';
import { getPagination, buildMeta } from '../utils/pagination.js';
import { recordAudit } from './audit.service.js';
import { notify } from './notification.service.js';
import { recalculateProductRating } from './product.service.js';

const reviewInclude = {
  customer: { select: { id: true, fullName: true, avatarUrl: true } },
  product: { select: { id: true, title: true, slug: true } },
  seller: { select: { id: true, fullName: true } },
};

export function serializeReview(review) {
  if (!review) return null;
  return {
    id: review.id,
    productId: review.productId,
    orderItemId: review.orderItemId,
    customerId: review.customerId,
    sellerId: review.sellerId,
    rating: review.rating,
    comment: review.comment,
    status: review.status,
    moderationReason: review.moderationReason,
    moderatedAt: review.moderatedAt,
    moderatedById: review.moderatedById,
    createdAt: review.createdAt,
    updatedAt: review.updatedAt,
    ...(review.customer ? { customer: review.customer } : {}),
    ...(review.product ? { product: review.product } : {}),
    ...(review.seller ? { seller: review.seller } : {}),
  };
}

export async function createReview(userId, { orderItemId, rating, comment }) {
  const orderItem = await prisma.orderItem.findUnique({
    where: { id: orderItemId },
    include: {
      order: { select: { id: true, buyerId: true, sellerId: true, status: true } },
      product: { select: { id: true, sellerId: true, title: true } },
      review: { select: { id: true } },
    },
  });
  if (!orderItem || orderItem.order.buyerId !== userId) {
    throw ApiError.notFound('Purchased item not found');
  }
  if (orderItem.order.status !== 'DELIVERED') {
    throw ApiError.unprocessable('You can review an item only after its order has been delivered', {
      code: 'REVIEW_NOT_ELIGIBLE',
      details: { orderStatus: orderItem.order.status },
    });
  }
  if (orderItem.product.sellerId === userId) {
    throw ApiError.forbidden('You cannot review your own product', { code: 'SELF_REVIEW_FORBIDDEN' });
  }
  if (orderItem.review) {
    throw ApiError.conflict('You have already reviewed this purchase', { code: 'ALREADY_REVIEWED' });
  }
  const existing = await prisma.review.findUnique({
    where: { customerId_productId: { customerId: userId, productId: orderItem.productId } },
  });
  if (existing) {
    throw ApiError.conflict('You have already reviewed this product', { code: 'ALREADY_REVIEWED' });
  }

  const trimmedComment = comment && comment.trim().length > 0 ? comment.trim() : null;

  try {
    const review = await prisma.review.create({
      data: {
        productId: orderItem.productId,
        orderItemId: orderItem.id,
        customerId: userId,
        sellerId: orderItem.order.sellerId,
        rating,
        comment: trimmedComment,
        status: 'PENDING',
      },
      include: reviewInclude,
    });
    return serializeReview(review);
  } catch (error) {
    if (error?.code === 'P2002') {
      throw ApiError.conflict('You have already reviewed this product', { code: 'ALREADY_REVIEWED' });
    }
    throw error;
  }
}

export async function listProductReviews(productId, query) {
  const product = await prisma.product.findFirst({
    where: {
      id: productId,
      status: 'APPROVED',
      isHidden: false,
      deletedAt: null,
      seller: { status: 'ACTIVE', salespersonProfile: { is: { status: 'APPROVED' } } },
    },
    select: { id: true },
  });
  if (!product) throw ApiError.notFound('Product not found');

  const { page, limit, skip, take } = getPagination(query);
  const where = { productId, status: 'APPROVED' };

  const [items, total, aggregate] = await Promise.all([
    prisma.review.findMany({
      where,
      include: { customer: { select: { id: true, fullName: true, avatarUrl: true } } },
      orderBy: { createdAt: 'desc' },
      skip,
      take,
    }),
    prisma.review.count({ where }),
    prisma.review.aggregate({ where, _avg: { rating: true }, _count: { _all: true } }),
  ]);

  return {
    items: items.map((review) => ({
      id: review.id,
      productId: review.productId,
      rating: review.rating,
      comment: review.comment,
      createdAt: review.createdAt,
      customer: review.customer,
    })),
    summary: {
      averageRating: aggregate._avg.rating ? Number(aggregate._avg.rating.toFixed(2)) : 0,
      totalReviews: aggregate._count._all,
    },
    meta: buildMeta({ page, limit, total }),
  };
}

export async function listAdminReviews(query) {
  const { page, limit, skip, take } = getPagination(query);
  const where = {};
  if (query.status) where.status = query.status;
  if (query.productId) where.productId = query.productId;

  const [items, total] = await prisma.$transaction([
    prisma.review.findMany({
      where,
      include: {
        ...reviewInclude,
        moderatedBy: { select: { id: true, fullName: true } },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take,
    }),
    prisma.review.count({ where }),
  ]);

  return {
    items: items.map((review) => ({
      ...serializeReview(review),
      moderatedBy: review.moderatedBy,
    })),
    meta: buildMeta({ page, limit, total }),
  };
}

export async function moderateReview(adminId, reviewId, { status, reason }, req) {
  const review = await prisma.review.findUnique({ where: { id: reviewId } });
  if (!review) throw ApiError.notFound('Review not found');
  if (review.status === status) {
    throw ApiError.conflict(`Review is already ${status}`, { code: 'DUPLICATE_REVIEW_ACTION' });
  }
  if (status === 'REJECTED' && !reason) {
    throw ApiError.unprocessable('A reason is required when rejecting a review', {
      code: 'REASON_REQUIRED',
    });
  }

  const result = await prisma.$transaction(async (tx) => {
    const updated = await tx.review.update({
      where: { id: reviewId },
      data: {
        status,
        moderatedById: adminId,
        moderatedAt: new Date(),
        moderationReason: status === 'REJECTED' ? reason : null,
      },
      include: {
        customer: { select: { id: true, fullName: true, avatarUrl: true } },
        product: { select: { id: true, title: true, slug: true } },
      },
    });
    const rating = await recalculateProductRating(review.productId, tx);
    await recordAudit(
      {
        actorId: adminId,
        action: status === 'APPROVED' ? 'review.approved' : 'review.rejected',
        entityType: 'Review',
        entityId: reviewId,
        metadata: {
          productId: review.productId,
          rating: review.rating,
          reason: reason ?? null,
        },
        req,
      },
      tx
    );
    return { updated, rating };
  });

  await notify({
    userId: review.customerId,
    type: 'REVIEW_MODERATED',
    title: status === 'APPROVED' ? 'Review published' : 'Review rejected',
    body:
      status === 'APPROVED'
        ? 'Your review has been approved and is now visible.'
        : `Your review was rejected.${reason ? ` Reason: ${reason}` : ''}`,
    data: { reviewId, productId: review.productId, status },
  });

  return {
    ...serializeReview(result.updated),
    productRating: result.rating,
  };
}
