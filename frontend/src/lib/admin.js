import { ACTIVE_ORDER_STATUSES, ORDER_STATUS_LABELS, REFUND_STATUS_LABELS } from './orders';
import { PRODUCT_STATUSES } from './seller';

export { REFUND_STATUS_LABELS };

export const USER_STATUSES = Object.freeze(['ACTIVE', 'SUSPENDED']);
export const SALESPERSON_STATUSES = Object.freeze(['PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED']);
export const SALESPERSON_STATUS_LABELS = Object.freeze({
  PENDING: 'Pending review',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  SUSPENDED: 'Suspended',
});

export const REVIEW_STATUSES = Object.freeze(['PENDING', 'APPROVED', 'REJECTED']);
export const REPORT_STATUSES = Object.freeze(['OPEN', 'REVIEWING', 'RESOLVED', 'DISMISSED']);
export const REPORT_STATUS_LABELS = Object.freeze({
  OPEN: 'Open',
  REVIEWING: 'Reviewing',
  RESOLVED: 'Resolved',
  DISMISSED: 'Dismissed',
});
export const REPORT_TARGET_TYPES = Object.freeze(['PRODUCT', 'SALESPERSON', 'ORDER', 'USER']);
export const REPORT_TARGET_LABELS = Object.freeze({
  PRODUCT: 'Product',
  SALESPERSON: 'Seller',
  ORDER: 'Order',
  USER: 'User',
});

export const REPORT_REASONS = Object.freeze({
  COUNTERFEIT: 'Counterfeit or replica',
  PROHIBITED: 'Prohibited item',
  MISLEADING: 'Misleading listing',
  FRAUD: 'Fraud or scam',
  OFFENSIVE: 'Offensive content',
  HARASSMENT: 'Harassment',
  SPAM: 'Spam',
  OTHER: 'Other',
});

export const REFUND_ACTION_LABELS = Object.freeze({
  APPROVED: 'Approve refund',
  REJECTED: 'Reject refund',
  PROCESSED: 'Process refund',
});

const ORDER_ACTION_META = Object.freeze({
  CONFIRMED: { label: 'Confirm order', variant: 'primary' },
  PROCESSING: { label: 'Start processing', variant: 'primary' },
  READY_FOR_SHIPMENT: { label: 'Mark ready for shipment', variant: 'primary' },
  SHIPPED: { label: 'Mark as shipped', variant: 'primary' },
  OUT_FOR_DELIVERY: { label: 'Mark out for delivery', variant: 'primary' },
  DELIVERED: { label: 'Mark as delivered', variant: 'primary' },
  RETURN_REQUESTED: { label: 'Mark return requested', variant: 'secondary' },
  RETURNED: { label: 'Mark as returned', variant: 'secondary' },
  REFUNDED: { label: 'Mark as refunded', variant: 'secondary' },
  CANCELLED: { label: 'Cancel order', variant: 'outlineDanger' },
  DISPUTED: { label: 'Mark as disputed', variant: 'secondary' },
});

export const ADMIN_ORDER_TRANSITIONS = Object.freeze({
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

export function getAdminOrderActions(order) {
  if (!order?.status) return [];
  return (ADMIN_ORDER_TRANSITIONS[order.status] || [])
    .filter((status) => status !== 'REFUNDED' || order.paymentStatus === 'REFUNDED')
    .map((status) => ({ status, ...(ORDER_ACTION_META[status] || { label: status, variant: 'secondary' }) }));
}

export function getAdminOrderActionDescription(action) {
  if (!action) return '';
  if (action.status === 'CANCELLED') {
    return 'Cancelling restores item stock. If the order was paid in a way that requires it, a refund request is created for review.';
  }
  if (action.status === 'RETURNED') {
    return 'Marking the order returned restocks its items. This is an administrative override over the normal seller flow.';
  }
  if (action.status === 'REFUNDED') {
    return 'This only moves the order status. Make sure the payment has already been fully refunded and the payment status is REFUNDED.';
  }
  if (action.status === 'DISPUTED') {
    return 'Marks the order as disputed so it can be investigated and resolved with the customer and seller.';
  }
  return `This moves the order to ${ORDER_STATUS_LABELS[action.status] || action.status}. The backend validates the transition.`;
}

export function getRefundActions(refund) {
  if (!refund?.status) return [];
  if (refund.status === 'PENDING') {
    return [
      { status: 'APPROVED', label: REFUND_ACTION_LABELS.APPROVED, variant: 'primary' },
      { status: 'REJECTED', label: REFUND_ACTION_LABELS.REJECTED, variant: 'outlineDanger' },
    ];
  }
  if (refund.status === 'APPROVED') {
    return [
      { status: 'PROCESSED', label: REFUND_ACTION_LABELS.PROCESSED, variant: 'primary' },
      { status: 'REJECTED', label: REFUND_ACTION_LABELS.REJECTED, variant: 'outlineDanger' },
    ];
  }
  if (refund.status === 'PROCESSING') {
    return [{ status: 'PROCESSED', label: 'Retry processing', variant: 'secondary' }];
  }
  return [];
}

export function formatPercent(value) {
  const rate = Number(value);
  if (!Number.isFinite(rate)) return '—';
  return `${Math.round(rate * 10000) / 100}%`;
}

export function getCategoryDepth(categories, category) {
  const byId = new Map((categories || []).map((item) => [item.id, item]));
  let depth = 0;
  let current = category;
  const seen = new Set();
  while (current?.parentId && byId.has(current.parentId) && !seen.has(current.parentId)) {
    seen.add(current.parentId);
    current = byId.get(current.parentId);
    depth += 1;
  }
  return depth;
}

export function getCategoryParentOptions(categories, excludeId = null) {
  const list = Array.isArray(categories) ? categories : [];
  const excluded = new Set();
  if (excludeId) {
    excluded.add(excludeId);
    let added = true;
    while (added) {
      added = false;
      for (const category of list) {
        if (category.parentId && excluded.has(category.parentId) && !excluded.has(category.id)) {
          excluded.add(category.id);
          added = true;
        }
      }
    }
  }
  return list
    .filter((category) => !excluded.has(category.id))
    .map((category) => {
      const depth = getCategoryDepth(list, category);
      return {
        id: category.id,
        label: `${'— '.repeat(depth)}${category.name}`,
      };
    });
}

export function getAuditActionLabel(action) {
  const labels = {
    'user.suspended': 'Suspended user',
    'user.reactivated': 'Reactivated user',
    'salesperson.approved': 'Approved seller',
    'salesperson.rejected': 'Rejected seller',
    'salesperson.suspended': 'Suspended seller',
    'salesperson.reactivated': 'Reactivated seller',
    'product.approved': 'Approved product',
    'product.rejected': 'Rejected product',
    'product.hidden': 'Hid product',
    'product.unhidden': 'Restored product',
    'product.deleted': 'Deleted product',
    'category.created': 'Created category',
    'category.updated': 'Updated category',
    'category.deleted': 'Deleted category',
    'order.status_updated': 'Updated order status',
    'order.cancelled': 'Cancelled order',
    'refund.created': 'Created refund',
    'refund.approved': 'Approved refund',
    'refund.rejected': 'Rejected refund',
    'refund.processed': 'Processed refund',
    'review.approved': 'Approved review',
    'review.rejected': 'Rejected review',
    'report.updated': 'Updated report',
    'setting.updated': 'Updated setting',
    'announcement.sent': 'Sent announcement',
  };
  if (labels[action]) return labels[action];
  if (!action) return 'Unknown action';
  return action
    .replaceAll('.', ' ')
    .replaceAll('_', ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

const SETTING_LABELS = Object.freeze({
  commission_rate: 'Commission rate',
  delivery_fee: 'Delivery fee',
  free_delivery_threshold: 'Free delivery threshold',
  return_window_days: 'Return window',
  platform_name: 'Platform name',
  support_email: 'Support email',
  maintenance_mode: 'Maintenance mode',
});

const SETTING_INPUT_TYPES = Object.freeze({
  commission_rate: 'number',
  delivery_fee: 'number',
  free_delivery_threshold: 'number',
  return_window_days: 'number',
  platform_name: 'text',
  support_email: 'email',
  maintenance_mode: 'boolean',
});

export function getSettingMeta(setting) {
  const key = setting?.key;
  return {
    label: SETTING_LABELS[key] || key || 'Setting',
    inputType: SETTING_INPUT_TYPES[key] || 'text',
    unit: key === 'commission_rate' ? 'decimal' : key === 'return_window_days' ? 'days' : null,
  };
}

export function getSettingDraft(setting) {
  const value = setting?.value;
  if (typeof value === 'boolean') return value;
  return value == null ? '' : String(value);
}

export function validateSettingDraft(key, draft) {
  if (key === 'maintenance_mode') {
    if (typeof draft !== 'boolean') {
      return { ok: false, message: 'Choose whether maintenance mode is on or off.' };
    }
    return { ok: true, value: draft };
  }

  if (key === 'platform_name') {
    const value = String(draft ?? '').trim();
    if (value.length < 1 || value.length > 100) {
      return { ok: false, message: 'Platform name must be between 1 and 100 characters.' };
    }
    return { ok: true, value };
  }

  if (key === 'support_email') {
    const value = String(draft ?? '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      return { ok: false, message: 'Enter a valid email address.' };
    }
    return { ok: true, value };
  }

  if (String(draft ?? '').trim() === '') {
    return { ok: false, message: 'Enter a value.' };
  }
  const value = Number(draft);
  if (!Number.isFinite(value)) {
    return { ok: false, message: 'Enter a valid number.' };
  }

  if (key === 'commission_rate') {
    if (value < 0 || value > 1) {
      return { ok: false, message: 'Commission rate must be between 0 and 1 (for example, 0.1 = 10%).' };
    }
    return { ok: true, value };
  }
  if (key === 'return_window_days') {
    if (!Number.isInteger(value) || value < 0 || value > 365) {
      return { ok: false, message: 'Return window must be a whole number between 0 and 365 days.' };
    }
    return { ok: true, value };
  }
  if (value < 0) {
    return { ok: false, message: 'Enter a non-negative number.' };
  }
  return { ok: true, value };
}

export function formatSettingDisplay(key, value) {
  if (typeof value === 'boolean') return value ? 'On' : 'Off';
  if (key === 'commission_rate') {
    const rate = Number(value);
    return Number.isFinite(rate) ? `${rate} (${formatPercent(rate)})` : String(value);
  }
  if (key === 'return_window_days') return `${value} day${Number(value) === 1 ? '' : 's'}`;
  if (key === 'delivery_fee' || key === 'free_delivery_threshold') {
    const amount = Number(value);
    return Number.isFinite(amount) ? `NPR ${amount.toLocaleString('en-US')}` : String(value);
  }
  return String(value);
}

export function buildAdminAnalytics({ orders = [], products = [], salespeople = [] } = {}) {
  const orderList = Array.isArray(orders) ? orders : [];
  const productList = Array.isArray(products) ? products : [];
  const sellerList = Array.isArray(salespeople) ? salespeople : [];

  const ordersByStatus = {};
  let orderValue = 0;
  let collectedValue = 0;
  for (const order of orderList) {
    ordersByStatus[order.status] = (ordersByStatus[order.status] || 0) + 1;
    if (order.status !== 'CANCELLED') {
      orderValue += Number(order.total) || 0;
      if (order.paymentStatus === 'PAID') collectedValue += Number(order.total) || 0;
    }
  }

  const productsByStatus = Object.fromEntries(PRODUCT_STATUSES.map((status) => [status, 0]));
  let totalViews = 0;
  let totalWishlist = 0;
  let totalSold = 0;
  for (const product of productList) {
    productsByStatus[product.status] = (productsByStatus[product.status] || 0) + 1;
    totalViews += Number(product.viewsCount) || 0;
    totalWishlist += Number(product.wishlistCount) || 0;
    totalSold += Number(product.soldCount) || 0;
  }

  const sellerByUserId = new Map(sellerList.map((seller) => [seller.userId || seller.user?.id, seller]));
  const sellerRows = new Map();
  for (const seller of sellerList) {
    const userId = seller.userId || seller.user?.id;
    sellerRows.set(userId, {
      userId,
      profileId: seller.id,
      businessName: seller.businessName || seller.user?.fullName || 'Unnamed seller',
      ownerName: seller.user?.fullName || '—',
      status: seller.status,
      commissionRate: seller.commissionRate,
      recentOrders: 0,
      deliveredOrders: 0,
      cancelledOrders: 0,
      recentOrderValue: 0,
    });
  }
  for (const order of orderList) {
    let row = sellerRows.get(order.sellerId);
    if (!row) {
      row = {
        userId: order.sellerId,
        profileId: sellerByUserId.get(order.sellerId)?.id || null,
        businessName:
          order.seller?.salespersonProfile?.businessName || order.seller?.fullName || 'Unknown seller',
        ownerName: order.seller?.fullName || '—',
        status: sellerByUserId.get(order.sellerId)?.status || 'UNKNOWN',
        commissionRate: sellerByUserId.get(order.sellerId)?.commissionRate ?? null,
        recentOrders: 0,
        deliveredOrders: 0,
        cancelledOrders: 0,
        recentOrderValue: 0,
      };
      sellerRows.set(order.sellerId, row);
    }
    row.recentOrders += 1;
    if (order.status === 'DELIVERED') row.deliveredOrders += 1;
    if (order.status === 'CANCELLED') row.cancelledOrders += 1;
    if (order.status !== 'CANCELLED') row.recentOrderValue += Number(order.total) || 0;
  }

  const sellerPerformance = [...sellerRows.values()].sort(
    (a, b) => b.recentOrderValue - a.recentOrderValue || b.recentOrders - a.recentOrders,
  );

  const productPerformance = [...productList]
    .sort(
      (a, b) =>
        (Number(b.soldCount) || 0) - (Number(a.soldCount) || 0) ||
        (Number(b.viewsCount) || 0) - (Number(a.viewsCount) || 0),
    )
    .slice(0, 10);

  return {
    orderSummary: {
      totalOrders: orderList.length,
      activeOrders: orderList.filter((order) => ACTIVE_ORDER_STATUSES.includes(order.status)).length,
      deliveredOrders: ordersByStatus.DELIVERED || 0,
      cancelledOrders: ordersByStatus.CANCELLED || 0,
      disputedOrders: ordersByStatus.DISPUTED || 0,
      orderValue,
      collectedValue,
    },
    ordersByStatus,
    productSummary: {
      totalProducts: productList.length,
      totalViews,
      totalWishlist,
      totalSold,
    },
    productsByStatus,
    sellerPerformance,
    productPerformance,
  };
}
