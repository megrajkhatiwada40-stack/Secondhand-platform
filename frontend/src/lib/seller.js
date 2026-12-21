import { ORDER_STATUS_LABELS } from './orders';

export const PRODUCT_STATUS_LABELS = Object.freeze({
  DRAFT: 'Draft',
  PENDING: 'Pending review',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  SOLD: 'Sold out',
  ARCHIVED: 'Archived',
});

export const PRODUCT_STATUS_TONES = Object.freeze({
  DRAFT: 'bg-slate-100 text-slate-700 ring-slate-500/20',
  PENDING: 'bg-amber-50 text-amber-800 ring-amber-600/20',
  APPROVED: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  REJECTED: 'bg-red-50 text-red-700 ring-red-600/20',
  SOLD: 'bg-sky-50 text-sky-700 ring-sky-600/20',
  ARCHIVED: 'bg-slate-100 text-slate-500 ring-slate-400/20',
});

export const PRODUCT_STATUSES = Object.freeze([
  'DRAFT',
  'PENDING',
  'APPROVED',
  'REJECTED',
  'SOLD',
  'ARCHIVED',
]);

export function getProductStatusLabel(status) {
  return PRODUCT_STATUS_LABELS[status] || status || 'Unknown';
}

/**
 * Mirrors SELLER_TRANSITIONS plus the documented seller-only exceptions:
 * cancelling a PENDING order and deciding a RETURN_REQUESTED order.
 */
export const SELLER_ACTIONS = Object.freeze({
  PENDING: [
    { status: 'CONFIRMED', label: 'Confirm order' },
    { status: 'CANCELLED', label: 'Cancel order', confirm: true, variant: 'outlineDanger' },
  ],
  CONFIRMED: [{ status: 'PROCESSING', label: 'Start processing' }],
  PROCESSING: [{ status: 'READY_FOR_SHIPMENT', label: 'Mark ready for shipment' }],
  READY_FOR_SHIPMENT: [{ status: 'SHIPPED', label: 'Mark as shipped' }],
  SHIPPED: [{ status: 'OUT_FOR_DELIVERY', label: 'Mark out for delivery' }],
  OUT_FOR_DELIVERY: [{ status: 'DELIVERED', label: 'Mark as delivered' }],
  RETURN_REQUESTED: [
    { status: 'RETURNED', label: 'Approve return', confirm: true, variant: 'outlineDanger' },
    { status: 'DELIVERED', label: 'Decline return' },
  ],
});

export function getSellerActions(order) {
  if (!order?.status) return [];
  return SELLER_ACTIONS[order.status] || [];
}

export function getSellerNextStep(order) {
  return getSellerActions(order)[0] || null;
}

export function getActionDescription(action) {
  if (!action) return '';
  if (action.status === 'CANCELLED') {
    return 'Cancelling restores item stock. If the order was paid, a refund request is created for an admin to review.';
  }
  if (action.status === 'RETURNED') {
    return 'Approving the return restocks the items. If the order was paid, a refund request is created for an admin to review.';
  }
  return `This moves the order to ${ORDER_STATUS_LABELS[action.status] || action.status}.`;
}

export function isApprovedProfile(profile) {
  return profile?.status === 'APPROVED';
}
