import { product } from './marketplaceFixtures';

export const customer = {
  id: 'customer-1',
  email: 'aarav@example.com',
  fullName: 'Aarav Sharma',
  phone: '+9779800000000',
  role: 'USER',
  status: 'ACTIVE',
  createdAt: '2026-01-05T00:00:00.000Z',
};

export const address = {
  id: 'address-1',
  userId: 'customer-1',
  label: 'Home',
  fullName: 'Aarav Sharma',
  phone: '+9779811111111',
  line1: 'Baneshwor Height',
  line2: null,
  city: 'Kathmandu',
  state: 'Bagmati',
  postalCode: '44600',
  country: 'Nepal',
  isDefault: true,
  createdAt: '2026-01-06T00:00:00.000Z',
};

export const secondAddress = {
  ...address,
  id: 'address-2',
  label: 'Office',
  fullName: 'Aarav Sharma',
  phone: '+9779822222222',
  line1: 'Durbar Marg',
  city: 'Kathmandu',
  state: null,
  postalCode: null,
  isDefault: false,
  createdAt: '2026-01-07T00:00:00.000Z',
};

export const publicSettings = {
  platformName: 'Hamro Naya Bazar',
  supportEmail: 'support@hamronayabazar.local',
  deliveryFee: 100,
  freeDeliveryThreshold: 5000,
  returnWindowDays: 7,
  onlinePaymentsEnabled: true,
};

const seller = {
  id: 'seller-1',
  fullName: 'Sita Maharjan',
  avatarUrl: 'https://example.com/sita.jpg',
  phone: '+9779800000001',
  email: 'seller@example.com',
  salespersonProfile: { businessName: 'Naya Bazar Electronics & Books', city: 'Kathmandu' },
};

export const orderItem = {
  id: 'order-item-1',
  productId: 'product-1',
  titleSnapshot: 'iPhone 13 128GB',
  priceSnapshot: 62000,
  quantity: 1,
  subtotal: 62000,
  conditionSnapshot: 'GOOD',
  imageSnapshot: 'https://example.com/iphone-front.jpg',
  product: {
    id: 'product-1',
    slug: 'iphone-13-128gb',
    status: 'APPROVED',
    image: 'https://example.com/iphone-front.jpg',
    deleted: false,
  },
  review: null,
};

export const secondOrderItem = {
  id: 'order-item-2',
  productId: 'product-2',
  titleSnapshot: 'Herbal Skincare Set',
  priceSnapshot: 1800,
  quantity: 2,
  subtotal: 3600,
  conditionSnapshot: 'LIKE_NEW',
  imageSnapshot: null,
  product: {
    id: 'product-2',
    slug: 'herbal-skincare-set',
    status: 'APPROVED',
    image: null,
    deleted: false,
  },
  review: null,
};

export const codOrder = {
  id: 'order-1',
  orderNumber: 'ORD-2026-0001',
  checkoutGroupId: 'group-1',
  buyerId: 'customer-1',
  sellerId: 'seller-1',
  status: 'PENDING',
  paymentMethod: 'COD',
  paymentStatus: 'PENDING',
  subtotal: 62000,
  deliveryFee: 0,
  discount: 0,
  total: 62000,
  shipping: {
    fullName: 'Aarav Sharma',
    phone: '+9779811111111',
    line1: 'Baneshwor Height',
    line2: null,
    city: 'Kathmandu',
    state: 'Bagmati',
    postalCode: '44600',
    country: 'Nepal',
  },
  notes: 'Call before delivery.',
  cancelReason: null,
  cancelledAt: null,
  returnReason: null,
  returnRequestedAt: null,
  deliveredAt: null,
  completedAt: null,
  createdAt: '2026-02-01T10:00:00.000Z',
  updatedAt: '2026-02-01T10:00:00.000Z',
  items: [orderItem],
  statusHistory: [
    {
      id: 'history-1',
      fromStatus: null,
      toStatus: 'PENDING',
      changedById: 'customer-1',
      changedBy: { id: 'customer-1', fullName: 'Aarav Sharma', role: 'USER' },
      note: 'Order placed',
      createdAt: '2026-02-01T10:00:00.000Z',
    },
  ],
  payments: [
    {
      id: 'payment-1',
      orderId: 'order-1',
      method: 'COD',
      provider: 'COD',
      status: 'PENDING',
      amount: 62000,
      providerReference: 'COD-ORD-2026-0001',
      failureReason: null,
      paidAt: null,
      createdAt: '2026-02-01T10:00:00.000Z',
      updatedAt: '2026-02-01T10:00:00.000Z',
    },
  ],
  refunds: [],
  seller,
  buyer: { id: 'customer-1', fullName: 'Aarav Sharma', email: 'aarav@example.com', phone: null },
  cancelledBy: null,
};

export const onlinePendingOrder = {
  ...codOrder,
  id: 'order-2',
  orderNumber: 'ORD-2026-0002',
  paymentMethod: 'ONLINE',
  paymentStatus: 'PENDING',
  payments: [
    {
      id: 'payment-2',
      orderId: 'order-2',
      method: 'ONLINE',
      provider: 'SANDBOX',
      status: 'PENDING',
      amount: 62000,
      providerReference: 'SBXPAY-ABC123',
      failureReason: null,
      paidAt: null,
      redirectUrl: 'http://localhost:4000/pay/checkout?reference=SBXPAY-ABC123',
      createdAt: '2026-02-02T10:00:00.000Z',
      updatedAt: '2026-02-02T10:00:00.000Z',
    },
  ],
};

export const onlineFailedOrder = {
  ...onlinePendingOrder,
  id: 'order-3',
  orderNumber: 'ORD-2026-0003',
  paymentStatus: 'FAILED',
  payments: [
    {
      ...onlinePendingOrder.payments[0],
      id: 'payment-3',
      orderId: 'order-3',
      status: 'FAILED',
      failureReason: 'Payment declined in sandbox checkout',
    },
  ],
};

export const shippedCodOrder = {
  ...codOrder,
  id: 'order-4',
  orderNumber: 'ORD-2026-0004',
  status: 'SHIPPED',
  statusHistory: [
    ...codOrder.statusHistory,
    {
      id: 'history-2',
      fromStatus: 'PENDING',
      toStatus: 'SHIPPED',
      changedById: 'seller-1',
      changedBy: { id: 'seller-1', fullName: 'Sita Maharjan', role: 'SALESPERSON' },
      note: 'Handed to courier',
      createdAt: '2026-02-03T10:00:00.000Z',
    },
  ],
};

export const deliveredOrder = {
  ...codOrder,
  id: 'order-5',
  orderNumber: 'ORD-2026-0005',
  status: 'DELIVERED',
  paymentStatus: 'PAID',
  deliveredAt: '2026-02-04T10:00:00.000Z',
  completedAt: '2026-02-04T10:00:00.000Z',
  payments: [
    {
      ...codOrder.payments[0],
      id: 'payment-5',
      orderId: 'order-5',
      status: 'PAID',
      paidAt: '2026-02-04T10:00:00.000Z',
    },
  ],
  statusHistory: [
    ...codOrder.statusHistory,
    {
      id: 'history-3',
      fromStatus: 'OUT_FOR_DELIVERY',
      toStatus: 'DELIVERED',
      changedById: 'customer-1',
      changedBy: { id: 'customer-1', fullName: 'Aarav Sharma', role: 'USER' },
      note: 'Delivery confirmed by buyer',
      createdAt: '2026-02-04T10:00:00.000Z',
    },
  ],
};

export const cancelledPaidOrder = {
  ...codOrder,
  id: 'order-6',
  orderNumber: 'ORD-2026-0006',
  status: 'CANCELLED',
  paymentStatus: 'PAID',
  cancelledAt: '2026-02-05T10:00:00.000Z',
  cancelReason: 'Cancelled by buyer',
  refunds: [
    {
      id: 'refund-1',
      orderId: 'order-6',
      paymentId: 'payment-1',
      amount: 62000,
      reason: 'Order cancelled',
      status: 'PENDING',
      providerReference: null,
      processedById: null,
      processedAt: null,
      createdAt: '2026-02-05T10:00:00.000Z',
      updatedAt: '2026-02-05T10:00:00.000Z',
    },
  ],
};

export const reviewedDeliveredOrder = {
  ...deliveredOrder,
  items: [
    {
      ...orderItem,
      review: {
        id: 'review-1',
        status: 'PENDING',
        rating: 5,
        comment: 'Great item, smooth handover.',
        createdAt: '2026-02-05T10:00:00.000Z',
      },
    },
  ],
};

export const ordersMeta = (page = 1, total = 2, limit = 10) => ({
  page,
  limit,
  total,
  totalPages: Math.max(1, Math.ceil(total / limit)),
  hasNextPage: page < Math.ceil(total / limit),
  hasPreviousPage: page > 1,
});

export const notifications = [
  {
    id: 'notification-1',
    type: 'ORDER_CREATED',
    title: 'Order placed',
    body: 'Your order ORD-2026-0001 has been placed.',
    data: { orderId: 'order-1', orderNumber: 'ORD-2026-0001' },
    isRead: false,
    readAt: null,
    createdAt: '2026-02-01T10:00:05.000Z',
  },
  {
    id: 'notification-2',
    type: 'MESSAGE_RECEIVED',
    title: 'New message from Sita Maharjan',
    body: 'Yes, it is still available.',
    data: { conversationId: 'conversation-1', messageId: 'msg-9', senderId: 'seller-1' },
    isRead: true,
    readAt: '2026-02-01T11:00:00.000Z',
    createdAt: '2026-02-01T09:00:00.000Z',
  },
  {
    id: 'notification-3',
    type: 'PAYMENT_RECEIVED',
    title: 'Payment received',
    body: 'We received your payment of Rs 62000.',
    data: { orderId: 'order-2', paymentId: 'payment-2' },
    isRead: false,
    readAt: null,
    createdAt: '2026-02-02T10:00:05.000Z',
  },
];

export const conversation = {
  id: 'conversation-1',
  customerId: 'customer-1',
  sellerId: 'seller-1',
  productId: 'product-1',
  otherParticipant: {
    id: 'seller-1',
    fullName: 'Sita Maharjan',
    avatarUrl: 'https://example.com/sita.jpg',
    role: 'SALESPERSON',
    businessName: 'Naya Bazar Electronics & Books',
  },
  lastMessage: {
    id: 'message-1',
    body: 'Is the price negotiable?',
    senderId: 'customer-1',
    createdAt: '2026-02-01T10:00:00.000Z',
    readAt: null,
  },
  unreadCount: 1,
  lastMessageAt: '2026-02-01T10:00:00.000Z',
  createdAt: '2026-02-01T09:00:00.000Z',
  updatedAt: '2026-02-01T10:00:00.000Z',
  product: {
    id: 'product-1',
    title: 'iPhone 13 128GB',
    slug: 'iphone-13-128gb',
    price: 62000,
    images: [{ url: 'https://example.com/iphone-front.jpg' }],
  },
};

export const conversationDetail = { ...conversation };

export const conversationMessages = [
  {
    id: 'message-1',
    conversationId: 'conversation-1',
    senderId: 'customer-1',
    body: 'Is the price negotiable?',
    readAt: null,
    createdAt: '2026-02-01T10:00:00.000Z',
    isMine: true,
    sender: { id: 'customer-1', fullName: 'Aarav Sharma', avatarUrl: null },
  },
  {
    id: 'message-2',
    conversationId: 'conversation-1',
    senderId: 'seller-1',
    body: 'Yes, slightly. Make an offer.',
    readAt: null,
    createdAt: '2026-02-01T10:05:00.000Z',
    isMine: false,
    sender: { id: 'seller-1', fullName: 'Sita Maharjan', avatarUrl: null },
  },
];

export { product };
