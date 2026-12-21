export const approvedSellerProfile = {
  id: 'profile-1',
  userId: 'seller-1',
  businessName: 'Naya Bazar Electronics & Books',
  description: 'Trusted local seller.',
  businessAddress: 'New Road',
  city: 'Kathmandu',
  phone: '+9779800000001',
  verificationDocuments: ['https://example.com/verification.pdf'],
  status: 'APPROVED',
  rejectionReason: null,
  suspensionReason: null,
  commissionRate: null,
  approvedAt: '2026-01-10T09:00:00.000Z',
  createdAt: '2026-01-05T09:00:00.000Z',
  updatedAt: '2026-01-10T09:00:00.000Z',
};

export const pendingSellerProfile = {
  ...approvedSellerProfile,
  status: 'PENDING',
  approvedAt: null,
};

export const rejectedSellerProfile = {
  ...approvedSellerProfile,
  status: 'REJECTED',
  approvedAt: null,
  rejectionReason: 'Verification document is unreadable.',
};

export const sellerDashboard = {
  profile: approvedSellerProfile,
  products: {
    total: 3,
    byStatus: { APPROVED: 1, PENDING: 1, DRAFT: 1 },
    totalViews: 120,
    totalWishlistAdds: 7,
    unitsSold: 4,
    stockOnHand: 11,
  },
  orders: {
    total: 3,
    byStatus: { DELIVERED: 1, PENDING: 1, SHIPPED: 1 },
    active: 2,
    delivered: 1,
  },
  earnings: {
    deliveredSales: 60000,
    deliveredRevenue: 60100,
    platformCommission: 6000,
    netEarnings: 54000,
    pendingEarnings: 9000,
  },
  reviews: { averageRating: 4.5, count: 2 },
  recentOrders: [
    {
      id: 'order-1',
      orderNumber: 'ORD-2026-0001',
      status: 'PENDING',
      paymentStatus: 'PENDING',
      total: 62000,
      sellerEarning: 55800,
      createdAt: '2026-02-02T10:00:00.000Z',
    },
  ],
};

export const sellerProductDraft = {
  id: 'product-1',
  sellerId: 'seller-1',
  categoryId: 'category-1',
  title: 'Vintage Camera',
  slug: 'vintage-camera',
  description: 'A well-kept vintage film camera with a leather case.',
  brand: 'Canon',
  model: 'AE-1',
  condition: 'GOOD',
  price: 12000,
  originalPrice: null,
  negotiable: true,
  location: 'Kathmandu',
  stock: 2,
  availability: true,
  status: 'DRAFT',
  isHidden: false,
  rejectionReason: null,
  approvedAt: null,
  viewsCount: 5,
  soldCount: 0,
  wishlistCount: 1,
  ratingAvg: 0,
  reviewCount: 2,
  category: { id: 'category-1', name: 'Cameras', slug: 'cameras', parentId: null },
  images: [{ id: 'image-1', url: 'https://example.com/camera.jpg', isPrimary: true, sortOrder: 0 }],
  specifications: [],
  createdAt: '2026-02-01T10:00:00.000Z',
  updatedAt: '2026-02-01T10:00:00.000Z',
};

export const sellerProductRejected = {
  ...sellerProductDraft,
  id: 'product-2',
  title: 'Broken Lamp',
  status: 'REJECTED',
  rejectionReason: 'Photo does not show the actual product.',
};

export const sellerProductApproved = {
  ...sellerProductDraft,
  id: 'product-3',
  title: 'Working Laptop',
  status: 'APPROVED',
  approvedAt: '2026-02-03T10:00:00.000Z',
};

export const sellerProductStats = {
  productId: 'product-1',
  title: 'Vintage Camera',
  status: 'DRAFT',
  stock: 2,
  viewsCount: 5,
  wishlistCount: 1,
  soldCount: 0,
  deliveredOrders: 0,
  deliveredUnits: 0,
  grossSales: 0,
};

export const sellerOrderPending = {
  id: 'order-1',
  orderNumber: 'ORD-2026-0001',
  buyerId: 'buyer-1',
  sellerId: 'seller-1',
  status: 'PENDING',
  paymentMethod: 'COD',
  paymentStatus: 'PENDING',
  subtotal: 62000,
  deliveryFee: 0,
  discount: 0,
  total: 62000,
  commissionRate: 0.1,
  commissionAmount: 6200,
  sellerEarning: 55800,
  shipping: {
    fullName: 'Aarav Sharma',
    phone: '+9779811111111',
    line1: 'Baneshwor Height',
    line2: null,
    city: 'Kathmandu',
    state: 'Bagmati',
    postalCode: null,
    country: 'Nepal',
  },
  notes: 'Call before delivery.',
  createdAt: '2026-02-02T10:00:00.000Z',
  updatedAt: '2026-02-02T10:00:00.000Z',
  items: [
    {
      id: 'item-1',
      productId: 'product-3',
      titleSnapshot: 'Working Laptop',
      priceSnapshot: 62000,
      quantity: 1,
      subtotal: 62000,
      conditionSnapshot: 'GOOD',
      imageSnapshot: null,
      product: { id: 'product-3', slug: 'working-laptop', status: 'APPROVED', image: null, deleted: false },
    },
  ],
  statusHistory: [
    {
      id: 'history-1',
      fromStatus: null,
      toStatus: 'PENDING',
      changedById: 'buyer-1',
      changedBy: { id: 'buyer-1', fullName: 'Aarav Sharma', role: 'USER' },
      note: null,
      createdAt: '2026-02-02T10:00:00.000Z',
    },
  ],
  payments: [],
  refunds: [],
  buyer: { id: 'buyer-1', fullName: 'Aarav Sharma', email: 'buyer@example.com' },
};

export const sellerOrderReturnRequested = {
  ...sellerOrderPending,
  id: 'order-2',
  orderNumber: 'ORD-2026-0002',
  status: 'RETURN_REQUESTED',
  paymentStatus: 'PAID',
  returnReason: 'Item is cracked',
};

export const sellerOrderDelivered = {
  ...sellerOrderPending,
  id: 'order-3',
  orderNumber: 'ORD-2026-0003',
  status: 'DELIVERED',
  paymentStatus: 'PAID',
  deliveredAt: '2026-02-04T10:00:00.000Z',
};

export const sellerOrdersMeta = (page = 1, total = 2) => ({
  page,
  limit: 10,
  total,
  totalPages: Math.max(1, Math.ceil(total / 10)),
  hasNextPage: page < Math.ceil(total / 10),
  hasPreviousPage: page > 1,
});

export const sellerEarnings = {
  summary: {
    deliveredOrders: 1,
    deliveredSales: 60000,
    deliveredRevenue: 60100,
    commissions: 6000,
    netEarnings: 54000,
    pendingOrders: 2,
    pendingEarnings: 9000,
    pendingCommissions: 1000,
  },
  ordersByStatus: { DELIVERED: 1, PENDING: 1, SHIPPED: 1 },
  transactions: [
    {
      orderId: 'order-1',
      orderNumber: 'ORD-2026-0001',
      status: 'DELIVERED',
      paymentStatus: 'PAID',
      paymentMethod: 'COD',
      subtotal: 60000,
      commissionRate: 0.1,
      commissionAmount: 6000,
      sellerEarning: 54000,
      createdAt: '2026-02-02T10:00:00.000Z',
    },
  ],
};

export const categoryTree = [
  {
    id: 'category-1',
    name: 'Electronics',
    children: [{ id: 'category-2', name: 'Cameras', children: [] }],
  },
];
