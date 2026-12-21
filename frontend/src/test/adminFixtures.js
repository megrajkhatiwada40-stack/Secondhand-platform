import { codOrder, onlinePendingOrder, customer } from './customerFixtures';
import { sellerOrderPending, approvedSellerProfile, pendingSellerProfile } from './sellerFixtures';

export const adminUser = {
  ...customer,
  id: 'admin-1',
  email: 'admin@hamronayabazar.local',
  fullName: 'Platform Administrator',
  role: 'ADMIN',
  status: 'ACTIVE',
};

export const sellerUser = {
  id: 'seller-1',
  email: 'seller@example.com',
  fullName: 'Sita Maharjan',
  phone: '+9779800000001',
  role: 'SALESPERSON',
  status: 'ACTIVE',
  createdAt: '2026-01-05T09:00:00.000Z',
  updatedAt: '2026-01-05T09:00:00.000Z',
  lastLoginAt: '2026-02-04T09:00:00.000Z',
  salespersonProfile: approvedSellerProfile,
};

export const adminUsers = [
  adminUser,
  sellerUser,
  { ...customer, createdAt: '2026-01-05T00:00:00.000Z', updatedAt: '2026-01-05T00:00:00.000Z' },
];

export const adminUserDetail = {
  ...customer,
  updatedAt: '2026-02-01T00:00:00.000Z',
  lastLoginAt: '2026-02-04T10:00:00.000Z',
  _count: { buyerOrders: 2, sellerOrders: 0, products: 0, reviewsWritten: 1 },
};

export const adminSellerPending = {
  ...pendingSellerProfile,
  id: 'profile-2',
  businessName: 'Sita Books',
  user: { ...sellerUser, salespersonProfile: undefined },
  verificationDocuments: ['https://example.com/citizenship-front.jpg', 'https://example.com/citizenship-back.jpg'],
};

export const adminSellerApproved = {
  ...approvedSellerProfile,
  commissionRate: 0.1,
  user: { ...sellerUser, salespersonProfile: undefined },
};

export const adminSellers = [adminSellerPending, adminSellerApproved];

export const adminCategoryElectronics = {
  id: 'category-1',
  name: 'Electronics',
  slug: 'electronics',
  description: 'Phones, cameras and accessories.',
  parentId: null,
  sortOrder: 1,
  isActive: true,
  totalProducts: 2,
  childrenCount: 1,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-02T00:00:00.000Z',
};

export const adminCategoryCameras = {
  id: 'category-2',
  name: 'Cameras',
  slug: 'cameras',
  description: 'Film and digital cameras.',
  parentId: 'category-1',
  sortOrder: 1,
  isActive: true,
  totalProducts: 1,
  childrenCount: 0,
  createdAt: '2026-01-02T00:00:00.000Z',
  updatedAt: '2026-01-03T00:00:00.000Z',
};

export const adminCategoryUnused = {
  id: 'category-3',
  name: 'Seasonal',
  slug: 'seasonal',
  description: '',
  parentId: null,
  sortOrder: 9,
  isActive: false,
  totalProducts: 0,
  childrenCount: 0,
  createdAt: '2026-01-03T00:00:00.000Z',
  updatedAt: '2026-01-03T00:00:00.000Z',
};

export const adminCategoryTree = [
  adminCategoryElectronics,
  adminCategoryCameras,
  adminCategoryUnused,
];

export const adminProduct = {
  id: 'product-1',
  title: 'Vintage Camera',
  slug: 'vintage-camera',
  description: 'A well-kept vintage film camera with a leather case.',
  brand: 'Canon',
  model: 'AE-1',
  condition: 'GOOD',
  price: 12000,
  originalPrice: 15000,
  negotiable: true,
  location: 'Kathmandu',
  stock: 2,
  availability: true,
  status: 'PENDING',
  isHidden: false,
  rejectionReason: null,
  approvedAt: null,
  viewsCount: 42,
  soldCount: 3,
  wishlistCount: 5,
  ratingAvg: 4.5,
  reviewCount: 2,
  createdAt: '2026-02-01T10:00:00.000Z',
  updatedAt: '2026-02-02T10:00:00.000Z',
  category: { id: 'category-2', name: 'Cameras' },
  seller: {
    id: 'seller-1',
    fullName: 'Sita Maharjan',
    email: 'seller@example.com',
    salespersonProfile: { id: 'profile-1', businessName: 'Naya Bazar Electronics & Books' },
  },
  images: [
    { id: 'image-1', url: 'https://example.com/camera-front.jpg', alt: 'Front', isPrimary: true, sortOrder: 0 },
  ],
  specifications: [{ id: 'spec-1', name: 'Lens', value: '50mm' }],
  moderationHistory: [
    {
      id: 'moderation-1',
      action: 'SUBMITTED',
      reason: null,
      createdAt: '2026-02-01T10:00:00.000Z',
      admin: null,
    },
  ],
  history: [
    {
      id: 'history-1',
      action: 'PRODUCT_SUBMITTED',
      actor: { fullName: 'Sita Maharjan' },
      createdAt: '2026-02-01T10:00:00.000Z',
    },
  ],
};

export const adminProductApproved = {
  ...adminProduct,
  id: 'product-2',
  title: 'Working Laptop',
  slug: 'working-laptop',
  status: 'APPROVED',
  isHidden: false,
  approvedAt: '2026-02-03T10:00:00.000Z',
};

export const adminProductHidden = {
  ...adminProductApproved,
  id: 'product-3',
  title: 'Hidden Speaker',
  slug: 'hidden-speaker',
  isHidden: true,
};

export const adminProducts = [adminProduct, adminProductApproved, adminProductHidden];

export const adminOrder = {
  ...codOrder,
  id: 'order-1',
  orderNumber: 'ORD-2026-0001',
  sellerId: 'seller-1',
  buyer: { id: 'customer-1', fullName: 'Aarav Sharma', email: 'aarav@example.com', phone: '+9779800000000' },
  seller: {
    id: 'seller-1',
    fullName: 'Sita Maharjan',
    email: 'seller@example.com',
    phone: '+9779800000001',
    salespersonProfile: { businessName: 'Naya Bazar Electronics & Books' },
  },
  paymentMethod: 'ONLINE',
  paymentStatus: 'PAID',
  payments: [
    {
      id: 'payment-1',
      orderId: 'order-1',
      method: 'ONLINE',
      provider: 'SANDBOX',
      status: 'PAID',
      amount: 62000,
      providerReference: 'SBXPAY-ABC123',
      failureReason: null,
      paidAt: '2026-02-01T10:05:00.000Z',
      createdAt: '2026-02-01T10:00:00.000Z',
      updatedAt: '2026-02-01T10:05:00.000Z',
    },
  ],
  refunds: [
    {
      id: 'refund-1',
      orderId: 'order-1',
      paymentId: 'payment-1',
      amount: 12000,
      reason: 'Item arrived damaged.',
      status: 'PENDING',
      providerReference: null,
      processedAt: null,
      createdAt: '2026-02-02T10:00:00.000Z',
      updatedAt: '2026-02-02T10:00:00.000Z',
    },
  ],
  commissionRate: 0.1,
  commissionAmount: 6200,
  sellerEarning: 55800,
};

export const adminOrders = [
  adminOrder,
  {
    ...onlinePendingOrder,
    id: 'order-2',
    orderNumber: 'ORD-2026-0002',
    seller: adminOrder.seller,
    refunds: [],
  },
];

export const adminRefundPending = {
  id: 'refund-1',
  orderId: 'order-1',
  paymentId: 'payment-1',
  amount: 12000,
  reason: 'Item arrived damaged.',
  status: 'PENDING',
  providerReference: null,
  processedAt: null,
  createdAt: '2026-02-02T10:00:00.000Z',
  updatedAt: '2026-02-02T10:00:00.000Z',
  order: { id: 'order-1', orderNumber: 'ORD-2026-0001', status: 'DELIVERED' },
  payment: { id: 'payment-1', method: 'ONLINE', provider: 'SANDBOX', status: 'PAID' },
};

export const adminRefundApproved = {
  ...adminRefundPending,
  id: 'refund-2',
  orderId: 'order-2',
  amount: 5000,
  status: 'APPROVED',
  order: { id: 'order-2', orderNumber: 'ORD-2026-0002', status: 'DISPUTED' },
};

export const adminRefunds = [adminRefundPending, adminRefundApproved];

export const adminReviewPending = {
  id: 'review-1',
  productId: 'product-2',
  rating: 4,
  comment: 'Works well and was packed carefully.',
  status: 'PENDING',
  moderationReason: null,
  createdAt: '2026-02-04T10:00:00.000Z',
  updatedAt: '2026-02-04T10:00:00.000Z',
  moderatedAt: null,
  product: { id: 'product-2', title: 'Working Laptop' },
  customer: { id: 'customer-1', fullName: 'Aarav Sharma' },
};

export const adminReviewApproved = {
  ...adminReviewPending,
  id: 'review-2',
  productId: 'product-1',
  rating: 5,
  comment: 'Excellent condition.',
  status: 'APPROVED',
  moderatedAt: '2026-02-05T10:00:00.000Z',
  product: { id: 'product-1', title: 'Vintage Camera' },
};

export const adminReviews = [adminReviewPending, adminReviewApproved];

export const adminReportOpen = {
  id: 'report-1',
  targetType: 'PRODUCT',
  targetId: 'product-1',
  productId: 'product-1',
  reason: 'MISLEADING',
  description: 'The photos look different from the described condition.',
  status: 'OPEN',
  resolutionNote: null,
  resolvedAt: null,
  resolvedBy: null,
  createdAt: '2026-02-05T10:00:00.000Z',
  reporter: { id: 'customer-1', fullName: 'Aarav Sharma', email: 'aarav@example.com' },
};

export const adminReportResolved = {
  ...adminReportOpen,
  id: 'report-2',
  targetType: 'ORDER',
  targetId: 'order-1',
  orderId: 'order-1',
  productId: null,
  reason: 'FRAUD',
  status: 'RESOLVED',
  resolutionNote: 'Investigated and resolved with both parties.',
  resolvedAt: '2026-02-06T10:00:00.000Z',
  resolvedBy: { fullName: 'Platform Administrator' },
};

export const adminReports = [adminReportOpen, adminReportResolved];

export const adminSettings = [
  {
    key: 'commission_rate',
    value: 0.1,
    defaultValue: 0.1,
    description: 'Default commission deducted from seller earnings.',
    hint: 'Decimal between 0 and 1',
    updatedAt: '2026-02-01T10:00:00.000Z',
  },
  {
    key: 'delivery_fee',
    value: 100,
    defaultValue: 100,
    description: 'Flat delivery fee applied at checkout.',
    hint: 'Non-negative number',
    updatedAt: '2026-02-01T10:00:00.000Z',
  },
  {
    key: 'maintenance_mode',
    value: false,
    defaultValue: false,
    description: 'Temporarily restrict the marketplace to administrators.',
    hint: 'Boolean',
    updatedAt: '2026-02-01T10:00:00.000Z',
  },
  {
    key: 'platform_name',
    value: 'Hamro Naya Bazar',
    defaultValue: 'Hamro Naya Bazar',
    description: 'Public name shown in the header.',
    hint: '1 to 100 characters',
    updatedAt: '2026-02-01T10:00:00.000Z',
  },
];

export const adminAuditEntries = [
  {
    id: 'audit-1',
    actorId: 'admin-1',
    actor: { id: 'admin-1', fullName: 'Platform Administrator', email: 'admin@hamronayabazar.local', role: 'ADMIN' },
    action: 'product.rejected',
    entityType: 'Product',
    entityId: 'product-1',
    metadata: { reason: 'Blurry photos' },
    createdAt: '2026-02-05T10:00:00.000Z',
  },
  {
    id: 'audit-2',
    actorId: 'admin-1',
    actor: { id: 'admin-1', fullName: 'Platform Administrator', email: 'admin@hamronayabazar.local', role: 'ADMIN' },
    action: 'setting.updated',
    entityType: 'PlatformSetting',
    entityId: 'commission_rate',
    metadata: { from: 0.1, to: 0.12 },
    createdAt: '2026-02-04T10:00:00.000Z',
  },
];

export const adminNotifications = [
  {
    id: 'notification-admin-1',
    type: 'ORDER_CREATED',
    title: 'Order placed',
    body: 'Order ORD-2026-0001 was placed.',
    data: { orderId: 'order-1' },
    isRead: false,
    createdAt: '2026-02-05T10:00:00.000Z',
  },
  {
    id: 'notification-admin-2',
    type: 'ACCOUNT_APPROVED',
    title: 'Seller application',
    body: 'A seller needs review.',
    data: { salespersonProfileId: 'profile-1' },
    isRead: true,
    createdAt: '2026-02-04T10:00:00.000Z',
  },
];

export const adminStats = {
  users: { total: 4, byRole: { USER: 1, SALESPERSON: 1, ADMIN: 1 }, byStatus: { ACTIVE: 3, SUSPENDED: 0 } },
  salespeople: { pendingApplications: 1, byStatus: { PENDING: 1, APPROVED: 1 } },
  products: {
    total: 3,
    hidden: 1,
    byStatus: { DRAFT: 0, PENDING: 1, APPROVED: 1, REJECTED: 0, SOLD: 0, ARCHIVED: 1 },
  },
  orders: { total: 2, pendingDeliveryOrDispute: 1, byStatus: { PENDING: 1, DELIVERED: 1 } },
  revenue: { grossRevenue: 62000, commissionEarned: 6200, sellerEarnings: 55800, paidOrders: 1 },
  refunds: { pendingCount: 1, pendingAmount: 12000 },
  moderation: { openReports: 1, pendingReviews: 1, pendingProducts: 1 },
  recentOrders: adminOrders.slice(0, 1),
  pendingSalespeople: [adminSellerPending],
};

export const adminAnalyticsOrders = [
  ...adminOrders.slice(0, 2),
  {
    ...adminOrder,
    id: 'order-3',
    orderNumber: 'ORD-2026-0003',
    status: 'DELIVERED',
    seller: adminOrder.seller,
    refunds: [],
  },
  {
    ...adminOrder,
    id: 'order-4',
    orderNumber: 'ORD-2026-0004',
    status: 'CANCELLED',
    seller: adminOrder.seller,
    refunds: [],
  },
];

export const adminAnalyticsProducts = [
  { ...adminProduct, id: 'product-1', status: 'APPROVED', soldCount: 5, viewsCount: 90, wishlistCount: 8 },
  { ...adminProductApproved, id: 'product-2', soldCount: 2, viewsCount: 30, wishlistCount: 2 },
  { ...adminProductHidden, id: 'product-3', soldCount: 0, viewsCount: 5, wishlistCount: 0 },
];

export const adminMeta = (page = 1, total = 2) => ({
  page,
  limit: 10,
  total,
  totalPages: Math.max(1, Math.ceil(total / 10)),
  hasNextPage: false,
  hasPreviousPage: page > 1,
});
