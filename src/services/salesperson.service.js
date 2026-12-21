import prisma from '../config/prisma.js';
import ApiError from '../utils/ApiError.js';

const ACTIVE_ORDER_STATUSES = [
  'PENDING',
  'CONFIRMED',
  'PROCESSING',
  'READY_FOR_SHIPMENT',
  'SHIPPED',
  'OUT_FOR_DELIVERY',
];

export function serializeSalespersonProfile(
  profile,
  { includeDocuments = false, includeUser = false } = {}
) {
  if (!profile) return null;
  const { user, ...rest } = profile;
  return {
    id: rest.id,
    userId: rest.userId,
    businessName: rest.businessName,
    description: rest.description,
    businessAddress: rest.businessAddress,
    city: rest.city,
    phone: rest.phone,
    ...(includeDocuments ? { verificationDocuments: rest.verificationDocuments } : {}),
    status: rest.status,
    rejectionReason: rest.rejectionReason,
    suspensionReason: rest.suspensionReason,
    commissionRate: rest.commissionRate == null ? null : Number(rest.commissionRate),
    approvedAt: rest.approvedAt,
    approvedById: rest.approvedById,
    createdAt: rest.createdAt,
    updatedAt: rest.updatedAt,
    ...(includeUser && user ? { user } : {}),
  };
}

async function loadProfile(userId) {
  const profile = await prisma.salespersonProfile.findUnique({ where: { userId } });
  if (!profile) throw ApiError.notFound('Salesperson profile not found');
  return profile;
}

export async function getMyProfile(userId) {
  const profile = await loadProfile(userId);
  return serializeSalespersonProfile(profile, { includeDocuments: true });
}

export async function updateMyProfile(userId, data) {
  await loadProfile(userId);
  const updated = await prisma.salespersonProfile.update({
    where: { userId },
    data: {
      ...(data.businessName !== undefined ? { businessName: data.businessName } : {}),
      ...(data.businessAddress !== undefined ? { businessAddress: data.businessAddress } : {}),
      ...(data.city !== undefined ? { city: data.city } : {}),
      ...(data.description !== undefined ? { description: data.description } : {}),
      ...(data.phone !== undefined ? { phone: data.phone } : {}),
      ...(data.verificationDocuments !== undefined
        ? { verificationDocuments: data.verificationDocuments }
        : {}),
    },
  });
  return serializeSalespersonProfile(updated, { includeDocuments: true });
}

export async function submitMyProfile(userId) {
  const profile = await loadProfile(userId);
  if (profile.status === 'APPROVED') {
    throw ApiError.conflict('Your salesperson account is already approved', {
      code: 'ALREADY_APPROVED',
    });
  }
  if (profile.status === 'SUSPENDED') {
    throw ApiError.forbidden('Your salesperson account is suspended. Please contact support.', {
      code: 'SALESPERSON_SUSPENDED',
    });
  }
  if (profile.status === 'PENDING') {
    return { ...serializeSalespersonProfile(profile, { includeDocuments: true }), alreadyPending: true };
  }
  if (!profile.verificationDocuments || profile.verificationDocuments.length === 0) {
    throw ApiError.unprocessable('Add at least one verification document before submitting', {
      code: 'VERIFICATION_DOCUMENTS_REQUIRED',
    });
  }
  const updated = await prisma.salespersonProfile.update({
    where: { userId },
    data: { status: 'PENDING', rejectionReason: null },
  });
  return { ...serializeSalespersonProfile(updated, { includeDocuments: true }), alreadyPending: false };
}

export async function getPublicSalesperson(userId) {
  const user = await prisma.user.findFirst({
    where: {
      id: userId,
      role: 'SALESPERSON',
      status: 'ACTIVE',
      salespersonProfile: { is: { status: 'APPROVED' } },
    },
    select: {
      id: true,
      fullName: true,
      avatarUrl: true,
      createdAt: true,
      salespersonProfile: {
        select: {
          id: true,
          businessName: true,
          description: true,
          city: true,
          approvedAt: true,
        },
      },
    },
  });
  if (!user) throw ApiError.notFound('Salesperson not found');

  const [productStats, rating] = await Promise.all([
    prisma.product.aggregate({
      where: {
        sellerId: userId,
        status: 'APPROVED',
        isHidden: false,
        deletedAt: null,
        category: { isActive: true },
      },
      _count: { _all: true },
      _sum: { soldCount: true },
    }),
    prisma.review.aggregate({
      where: { sellerId: userId, status: 'APPROVED' },
      _avg: { rating: true },
      _count: { _all: true },
    }),
  ]);

  return {
    id: user.id,
    fullName: user.fullName,
    avatarUrl: user.avatarUrl,
    memberSince: user.createdAt,
    profile: user.salespersonProfile,
    stats: {
      activeListings: productStats._count._all,
      itemsSold: productStats._sum.soldCount ?? 0,
      ratingAvg: rating._avg.rating ? Number(rating._avg.rating.toFixed(2)) : 0,
      reviewCount: rating._count._all,
    },
  };
}

export async function getMyDashboard(userId) {
  const profile = await loadProfile(userId);

  const [
    productGroups,
    productAgg,
    orderGroups,
    deliveredAgg,
    activeAgg,
    ratingAgg,
    recentOrders,
  ] = await Promise.all([
    prisma.product.groupBy({
      by: ['status'],
      where: { sellerId: userId, deletedAt: null },
      _count: { _all: true },
    }),
    prisma.product.aggregate({
      where: { sellerId: userId, deletedAt: null },
      _sum: { viewsCount: true, wishlistCount: true, soldCount: true, stock: true },
      _count: { _all: true },
    }),
    prisma.order.groupBy({
      by: ['status'],
      where: { sellerId: userId },
      _count: { _all: true },
    }),
    prisma.order.aggregate({
      where: { sellerId: userId, status: 'DELIVERED' },
      _sum: { subtotal: true, total: true, commissionAmount: true, sellerEarning: true },
      _count: { _all: true },
    }),
    prisma.order.aggregate({
      where: { sellerId: userId, status: { in: ACTIVE_ORDER_STATUSES } },
      _sum: { sellerEarning: true, subtotal: true },
      _count: { _all: true },
    }),
    prisma.review.aggregate({
      where: { sellerId: userId, status: 'APPROVED' },
      _avg: { rating: true },
      _count: { _all: true },
    }),
    prisma.order.findMany({
      where: { sellerId: userId },
      orderBy: { createdAt: 'desc' },
      take: 5,
      select: {
        id: true,
        orderNumber: true,
        status: true,
        paymentStatus: true,
        total: true,
        sellerEarning: true,
        createdAt: true,
      },
    }),
  ]);

  const productsByStatus = Object.fromEntries(productGroups.map((g) => [g.status, g._count._all]));
  const ordersByStatus = Object.fromEntries(orderGroups.map((g) => [g.status, g._count._all]));

  return {
    profile: serializeSalespersonProfile(profile, { includeDocuments: true }),
    products: {
      total: productAgg._count._all,
      byStatus: productsByStatus,
      totalViews: productAgg._sum.viewsCount ?? 0,
      totalWishlistAdds: productAgg._sum.wishlistCount ?? 0,
      unitsSold: productAgg._sum.soldCount ?? 0,
      stockOnHand: productAgg._sum.stock ?? 0,
    },
    orders: {
      total: Object.values(ordersByStatus).reduce((a, b) => a + b, 0),
      byStatus: ordersByStatus,
      active: activeAgg._count._all,
      delivered: deliveredAgg._count._all,
    },
    earnings: {
      deliveredSales: deliveredAgg._sum.subtotal ? Number(deliveredAgg._sum.subtotal) : 0,
      deliveredRevenue: deliveredAgg._sum.total ? Number(deliveredAgg._sum.total) : 0,
      platformCommission: deliveredAgg._sum.commissionAmount
        ? Number(deliveredAgg._sum.commissionAmount)
        : 0,
      netEarnings: deliveredAgg._sum.sellerEarning ? Number(deliveredAgg._sum.sellerEarning) : 0,
      pendingEarnings: activeAgg._sum.sellerEarning ? Number(activeAgg._sum.sellerEarning) : 0,
    },
    reviews: {
      averageRating: ratingAgg._avg.rating ? Number(ratingAgg._avg.rating.toFixed(2)) : 0,
      count: ratingAgg._count._all,
    },
    recentOrders: recentOrders.map((order) => ({
      ...order,
      total: Number(order.total),
      sellerEarning: Number(order.sellerEarning),
    })),
  };
}

export async function getMyEarnings(userId) {
  await loadProfile(userId);
  const [deliveredAgg, activeAgg, orderGroups, transactions] = await Promise.all([
    prisma.order.aggregate({
      where: { sellerId: userId, status: 'DELIVERED' },
      _sum: { subtotal: true, total: true, commissionAmount: true, sellerEarning: true },
      _count: { _all: true },
    }),
    prisma.order.aggregate({
      where: { sellerId: userId, status: { in: ACTIVE_ORDER_STATUSES } },
      _sum: { sellerEarning: true, subtotal: true, commissionAmount: true },
      _count: { _all: true },
    }),
    prisma.order.groupBy({
      by: ['status'],
      where: { sellerId: userId },
      _count: { _all: true },
    }),
    prisma.order.findMany({
      where: { sellerId: userId },
      orderBy: { createdAt: 'desc' },
      take: 50,
      select: {
        id: true,
        orderNumber: true,
        status: true,
        paymentStatus: true,
        paymentMethod: true,
        subtotal: true,
        commissionRate: true,
        commissionAmount: true,
        sellerEarning: true,
        createdAt: true,
      },
    }),
  ]);

  return {
    summary: {
      deliveredOrders: deliveredAgg._count._all,
      deliveredSales: deliveredAgg._sum.subtotal ? Number(deliveredAgg._sum.subtotal) : 0,
      deliveredRevenue: deliveredAgg._sum.total ? Number(deliveredAgg._sum.total) : 0,
      commissions: deliveredAgg._sum.commissionAmount
        ? Number(deliveredAgg._sum.commissionAmount)
        : 0,
      netEarnings: deliveredAgg._sum.sellerEarning ? Number(deliveredAgg._sum.sellerEarning) : 0,
      pendingOrders: activeAgg._count._all,
      pendingEarnings: activeAgg._sum.sellerEarning ? Number(activeAgg._sum.sellerEarning) : 0,
      pendingCommissions: activeAgg._sum.commissionAmount
        ? Number(activeAgg._sum.commissionAmount)
        : 0,
    },
    ordersByStatus: Object.fromEntries(orderGroups.map((g) => [g.status, g._count._all])),
    transactions: transactions.map((order) => ({
      orderId: order.id,
      orderNumber: order.orderNumber,
      status: order.status,
      paymentStatus: order.paymentStatus,
      paymentMethod: order.paymentMethod,
      subtotal: Number(order.subtotal),
      commissionRate: Number(order.commissionRate),
      commissionAmount: Number(order.commissionAmount),
      sellerEarning: Number(order.sellerEarning),
      createdAt: order.createdAt,
    })),
  };
}
