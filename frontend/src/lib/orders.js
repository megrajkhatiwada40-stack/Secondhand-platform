export const ORDER_STATUSES = Object.freeze([
  'PENDING',
  'CONFIRMED',
  'PROCESSING',
  'READY_FOR_SHIPMENT',
  'SHIPPED',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
  'CANCELLED',
  'RETURN_REQUESTED',
  'RETURNED',
  'REFUNDED',
  'DISPUTED',
]);

export const ORDER_STATUS_LABELS = Object.freeze({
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
});

export const ORDER_STATUS_TONES = Object.freeze({
  PENDING: 'bg-amber-50 text-amber-800 ring-amber-600/20',
  CONFIRMED: 'bg-sky-50 text-sky-700 ring-sky-600/20',
  PROCESSING: 'bg-sky-50 text-sky-700 ring-sky-600/20',
  READY_FOR_SHIPMENT: 'bg-indigo-50 text-indigo-700 ring-indigo-600/20',
  SHIPPED: 'bg-indigo-50 text-indigo-700 ring-indigo-600/20',
  OUT_FOR_DELIVERY: 'bg-violet-50 text-violet-700 ring-violet-600/20',
  DELIVERED: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  CANCELLED: 'bg-red-50 text-red-700 ring-red-600/20',
  RETURN_REQUESTED: 'bg-orange-50 text-orange-700 ring-orange-600/20',
  RETURNED: 'bg-orange-50 text-orange-700 ring-orange-600/20',
  REFUNDED: 'bg-slate-100 text-slate-700 ring-slate-500/20',
  DISPUTED: 'bg-rose-50 text-rose-700 ring-rose-600/20',
});

export const PAYMENT_STATUS_LABELS = Object.freeze({
  PENDING: 'Payment pending',
  PAID: 'Paid',
  FAILED: 'Payment failed',
  REFUNDED: 'Refunded',
  PARTIALLY_REFUNDED: 'Partially refunded',
});

export const PAYMENT_STATUS_TONES = Object.freeze({
  PENDING: 'bg-amber-50 text-amber-800 ring-amber-600/20',
  PAID: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  FAILED: 'bg-red-50 text-red-700 ring-red-600/20',
  REFUNDED: 'bg-slate-100 text-slate-700 ring-slate-500/20',
  PARTIALLY_REFUNDED: 'bg-orange-50 text-orange-700 ring-orange-600/20',
});

export const PAYMENT_METHOD_LABELS = Object.freeze({
  COD: 'Cash on Delivery',
  ONLINE: 'Online payment',
});

export const REFUND_STATUS_LABELS = Object.freeze({
  PENDING: 'Pending review',
  APPROVED: 'Approved',
  PROCESSING: 'Processing',
  REJECTED: 'Rejected',
  PROCESSED: 'Refunded',
});

export const REFUND_STATUS_TONES = Object.freeze({
  PENDING: 'bg-amber-50 text-amber-800 ring-amber-600/20',
  APPROVED: 'bg-sky-50 text-sky-700 ring-sky-600/20',
  PROCESSING: 'bg-indigo-50 text-indigo-700 ring-indigo-600/20',
  REJECTED: 'bg-red-50 text-red-700 ring-red-600/20',
  PROCESSED: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
});

export const ORDER_PROGRESS_STEPS = Object.freeze([
  { status: 'PENDING', label: 'Order placed' },
  { status: 'CONFIRMED', label: 'Confirmed' },
  { status: 'PROCESSING', label: 'Processing' },
  { status: 'READY_FOR_SHIPMENT', label: 'Ready for shipment' },
  { status: 'SHIPPED', label: 'Shipped' },
  { status: 'OUT_FOR_DELIVERY', label: 'Out for delivery' },
  { status: 'DELIVERED', label: 'Delivered' },
]);

/** Statuses that still count as in progress for dashboard totals. */
export const ACTIVE_ORDER_STATUSES = Object.freeze([
  'PENDING',
  'CONFIRMED',
  'PROCESSING',
  'READY_FOR_SHIPMENT',
  'SHIPPED',
  'OUT_FOR_DELIVERY',
  'RETURN_REQUESTED',
  'DISPUTED',
]);

/** Mirrors BUYER_CANCELLABLE_STATUSES on the backend. */
export const BUYER_CANCELLABLE_STATUSES = Object.freeze(['PENDING', 'CONFIRMED']);
/** Mirrors BUYER_DELIVERY_CONFIRM_STATUSES on the backend. */
export const BUYER_DELIVERY_CONFIRM_STATUSES = Object.freeze(['SHIPPED', 'OUT_FOR_DELIVERY']);
/** Statuses from which a buyer may open a dispute on the backend. */
export const BUYER_DISPUTABLE_STATUSES = Object.freeze([
  'PENDING',
  'CONFIRMED',
  'PROCESSING',
  'READY_FOR_SHIPMENT',
  'SHIPPED',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
  'RETURN_REQUESTED',
]);
/** Statuses in which an unpaid online order may be paid. */
export const PAYABLE_ORDER_STATUSES = Object.freeze(['PENDING', 'CONFIRMED']);

export function getOrderStatusLabel(status) {
  return ORDER_STATUS_LABELS[status] || status || 'Unknown';
}

export function getOrderSellerName(order) {
  return (
    order?.seller?.salespersonProfile?.businessName ||
    order?.seller?.fullName ||
    'Local seller'
  );
}

export function getOrderItemCount(order) {
  if (!Array.isArray(order?.items)) return 0;
  return order.items.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);
}

export function canCancelOrder(order) {
  return Boolean(order && BUYER_CANCELLABLE_STATUSES.includes(order.status));
}

export function canConfirmDelivery(order) {
  if (!order || !BUYER_DELIVERY_CONFIRM_STATUSES.includes(order.status)) return false;
  if (order.paymentMethod === 'ONLINE' && order.paymentStatus !== 'PAID') return false;
  return true;
}

/**
 * Return eligibility mirrors the backend: delivered order + within the
 * configured return window. When the window is unknown (settings not loaded),
 * only the delivered check is applied and the backend remains authoritative.
 */
export function canReturnOrder(order, returnWindowDays = null, now = Date.now()) {
  if (!order || order.status !== 'DELIVERED') return false;
  if (returnWindowDays == null || returnWindowDays === '') return true;
  const days = Number(returnWindowDays);
  if (!Number.isFinite(days) || days <= 0) return false;
  const deliveredAt = order.deliveredAt || order.completedAt;
  if (!deliveredAt) return false;
  const deliveredTime = new Date(deliveredAt).getTime();
  if (Number.isNaN(deliveredTime)) return false;
  return now - deliveredTime <= days * 24 * 60 * 60 * 1000;
}

export function canDisputeOrder(order) {
  return Boolean(order && BUYER_DISPUTABLE_STATUSES.includes(order.status));
}

export function canPayOnline(order) {
  if (!order || order.paymentMethod !== 'ONLINE') return false;
  if (order.paymentStatus === 'PAID') return false;
  if (['REFUNDED', 'PARTIALLY_REFUNDED'].includes(order.paymentStatus)) return false;
  return PAYABLE_ORDER_STATUSES.includes(order.status);
}

export function canReviewOrderItem(order, item) {
  if (!order || !item) return false;
  return order.status === 'DELIVERED' && !item.review;
}

export function formatAddressLines(shipping) {
  if (!shipping) return [];
  const lines = [];
  if (shipping.fullName) lines.push(shipping.fullName);
  if (shipping.phone) lines.push(shipping.phone);
  if (shipping.line1) lines.push(shipping.line1);
  if (shipping.line2) lines.push(shipping.line2);
  const area = [shipping.city, shipping.state, shipping.postalCode].filter(Boolean).join(', ');
  if (area) lines.push(area);
  if (shipping.country) lines.push(shipping.country);
  return lines;
}

export function formatSingleLineAddress(address) {
  if (!address) return '';
  return [
    address.line1,
    address.line2,
    address.city,
    address.state,
    address.postalCode,
    address.country,
  ]
    .filter(Boolean)
    .join(', ');
}
