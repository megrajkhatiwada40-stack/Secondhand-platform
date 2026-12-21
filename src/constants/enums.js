export const ROLES = Object.freeze({
  ADMIN: 'ADMIN',
  USER: 'USER',
  SALESPERSON: 'SALESPERSON',
});

export const ACCOUNT_STATUS = Object.freeze({
  ACTIVE: 'ACTIVE',
  SUSPENDED: 'SUSPENDED',
});

export const SALESPERSON_STATUS = Object.freeze({
  PENDING: 'PENDING',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
  SUSPENDED: 'SUSPENDED',
});

export const PRODUCT_CONDITIONS = Object.freeze([
  'LIKE_NEW',
  'EXCELLENT',
  'GOOD',
  'FAIR',
]);

export const PRODUCT_STATUS = Object.freeze({
  DRAFT: 'DRAFT',
  PENDING: 'PENDING',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
  SOLD: 'SOLD',
  ARCHIVED: 'ARCHIVED',
});

export const ORDER_STATUS = Object.freeze({
  PENDING: 'PENDING',
  CONFIRMED: 'CONFIRMED',
  PROCESSING: 'PROCESSING',
  READY_FOR_SHIPMENT: 'READY_FOR_SHIPMENT',
  SHIPPED: 'SHIPPED',
  OUT_FOR_DELIVERY: 'OUT_FOR_DELIVERY',
  DELIVERED: 'DELIVERED',
  CANCELLED: 'CANCELLED',
  RETURN_REQUESTED: 'RETURN_REQUESTED',
  RETURNED: 'RETURNED',
  REFUNDED: 'REFUNDED',
  DISPUTED: 'DISPUTED',
});

export const ORDER_STATUSES = Object.freeze(Object.values(ORDER_STATUS));

/**
 * Valid order status transitions. Only transitions listed here may occur,
 * regardless of role. Role checks are applied on top by the order service.
 */
export const ORDER_TRANSITIONS = Object.freeze({
  PENDING: ['CONFIRMED', 'CANCELLED', 'DISPUTED'],
  CONFIRMED: ['PROCESSING', 'CANCELLED', 'DISPUTED'],
  PROCESSING: ['READY_FOR_SHIPMENT', 'CANCELLED', 'DISPUTED'],
  READY_FOR_SHIPMENT: ['SHIPPED', 'CANCELLED', 'DISPUTED'],
  SHIPPED: ['OUT_FOR_DELIVERY', 'DELIVERED', 'DISPUTED'],
  OUT_FOR_DELIVERY: ['DELIVERED', 'DISPUTED'],
  DELIVERED: ['RETURN_REQUESTED', 'DISPUTED'],
  RETURN_REQUESTED: ['RETURNED', 'DELIVERED', 'DISPUTED'],
  RETURNED: ['REFUNDED', 'DISPUTED'],
  REFUNDED: [],
  CANCELLED: [],
  DISPUTED: ['CANCELLED', 'RETURNED', 'REFUNDED', 'DELIVERED', 'PROCESSING'],
});

/** Statuses a buyer may cancel from. */
export const BUYER_CANCELLABLE_STATUSES = Object.freeze(['PENDING', 'CONFIRMED']);

/** Transitions a seller may drive. */
export const SELLER_TRANSITIONS = Object.freeze({
  PENDING: ['CONFIRMED'],
  CONFIRMED: ['PROCESSING'],
  PROCESSING: ['READY_FOR_SHIPMENT'],
  READY_FOR_SHIPMENT: ['SHIPPED'],
  SHIPPED: ['OUT_FOR_DELIVERY'],
  OUT_FOR_DELIVERY: ['DELIVERED'],
});

/** Statuses from which a buyer may confirm delivery themselves. */
export const BUYER_DELIVERY_CONFIRM_STATUSES = Object.freeze(['SHIPPED', 'OUT_FOR_DELIVERY']);

export const PAYMENT_METHODS = Object.freeze(['COD', 'ONLINE']);
export const PAYMENT_STATUS = Object.freeze({
  PENDING: 'PENDING',
  PAID: 'PAID',
  FAILED: 'FAILED',
  REFUNDED: 'REFUNDED',
  PARTIALLY_REFUNDED: 'PARTIALLY_REFUNDED',
});

export const PAYMENT_PROVIDERS = Object.freeze(['COD', 'SANDBOX', 'ESEWA', 'KHALTI']);

export const REFUND_STATUS = Object.freeze({
  PENDING: 'PENDING',
  APPROVED: 'APPROVED',
  PROCESSING: 'PROCESSING',
  REJECTED: 'REJECTED',
  PROCESSED: 'PROCESSED',
});

export const REVIEW_STATUS = Object.freeze({
  PENDING: 'PENDING',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
});

export const REPORT_TARGET_TYPES = Object.freeze([
  'PRODUCT',
  'SALESPERSON',
  'ORDER',
  'USER',
]);

export const REPORT_STATUS = Object.freeze({
  OPEN: 'OPEN',
  REVIEWING: 'REVIEWING',
  RESOLVED: 'RESOLVED',
  DISMISSED: 'DISMISSED',
});

export const NOTIFICATION_TYPES = Object.freeze([
  'ACCOUNT_APPROVED',
  'ACCOUNT_REJECTED',
  'ACCOUNT_SUSPENDED',
  'ACCOUNT_REACTIVATED',
  'PRODUCT_APPROVED',
  'PRODUCT_REJECTED',
  'PRODUCT_HIDDEN',
  'PRODUCT_DELETED',
  'ORDER_CREATED',
  'ORDER_STATUS_CHANGED',
  'ORDER_CANCELLED',
  'RETURN_UPDATED',
  'PAYMENT_RECEIVED',
  'PAYMENT_FAILED',
  'REFUND_UPDATED',
  'MESSAGE_RECEIVED',
  'ADMIN_ANNOUNCEMENT',
  'REVIEW_MODERATED',
  'REPORT_UPDATED',
]);

export const SORTABLE_PRODUCT_FIELDS = Object.freeze({
  newest: { createdAt: 'desc' },
  oldest: { createdAt: 'asc' },
  'price-asc': { price: 'asc' },
  'price-desc': { price: 'desc' },
  'rating-desc': { ratingAvg: 'desc' },
  'popular': { viewsCount: 'desc' },
});
