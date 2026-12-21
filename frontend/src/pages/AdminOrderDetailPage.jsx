import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CreditCard,
  Package,
  RefreshCw,
  RotateCcw,
  Truck,
  UserRound,
} from 'lucide-react';
import Button, { buttonClasses } from '../components/ui/Button';
import EmptyState from '../components/ui/EmptyState';
import Modal from '../components/ui/Modal';
import { PageLoader } from '../components/ui/Loading';
import SafeImage from '../components/ui/SafeImage';
import { useToast } from '../components/ui/ToastProvider';
import { OrderStatusBadge, PaymentStatusBadge, RefundStatusBadge } from '../components/customer/StatusBadges';
import {
  AdminDetailGrid,
  AdminDetailItem,
  AdminErrorState,
  AdminPageHeader,
  AdminStatusBadge,
} from '../components/admin/AdminUI';
import { getApiError } from '../lib/errors';
import { formatDateTime } from '../lib/format';
import { formatPrice, getConditionLabel } from '../lib/marketplace';
import {
  PAYMENT_METHOD_LABELS,
  formatAddressLines,
} from '../lib/orders';
import {
  getAdminOrderActionDescription,
  getAdminOrderActions,
  getRefundActions,
} from '../lib/admin';
import { refundCreateSchema } from '../lib/schemas/adminSchemas';
import { useRealtimeEvent } from '../lib/useRealtime';
import { adminService } from '../services/adminService';

function RefundCreateDialog({ open, busy, error, onClose, onSubmit }) {
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [fieldError, setFieldError] = useState(null);

  useEffect(() => {
    if (!open) return;
    setAmount('');
    setReason('');
    setFieldError(null);
  }, [open]);

  if (!open) return null;

  const handleSubmit = (event) => {
    event.preventDefault();
    const parsed = refundCreateSchema.safeParse({ amount, reason });
    if (!parsed.success) {
      setFieldError(parsed.error.issues[0]?.message || 'Check the refund details.');
      return;
    }
    setFieldError(null);
    onSubmit({ amount: parsed.data.amount, reason: parsed.data.reason });
  };

  return (
    <Modal
      open={open}
      title="Create refund request"
      description="This creates a PENDING refund. Approve or process it later from the Refunds page."
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <form onSubmit={handleSubmit} noValidate>
        {fieldError || error ? (
          <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
            {fieldError || error}
          </p>
        ) : null}
        <label htmlFor="admin-refund-amount" className="block text-sm font-semibold text-slate-800">
          Refund amount <span className="text-xs font-normal text-slate-400">Optional</span>
        </label>
        <input
          id="admin-refund-amount"
          type="number"
          min="0.01"
          step="0.01"
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          disabled={busy}
          placeholder="Leave blank for the full remaining refundable amount"
          className="mt-1.5 block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 disabled:bg-slate-50"
        />
        <p className="mt-1.5 text-xs text-slate-500">
          Leave blank to refund everything still available on the captured payment. Partial refunds
          are allowed when an amount is entered.
        </p>
        <label htmlFor="admin-refund-reason" className="mt-4 block text-sm font-semibold text-slate-800">
          Refund reason <span className="text-red-500">*</span>
        </label>
        <textarea
          id="admin-refund-reason"
          rows={3}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          maxLength={1000}
          disabled={busy}
          placeholder="Explain why this order is being refunded."
          className="mt-1.5 block w-full resize-y rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 disabled:bg-slate-50"
        />
        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" loading={busy} loadingText="Creating…">
            Create refund request
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export default function AdminOrderDetailPage() {
  const { id } = useParams();
  const toast = useToast();
  const [order, setOrder] = useState(null);
  const [status, setStatus] = useState('loading');
  const [loadError, setLoadError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [orderAction, setOrderAction] = useState(null);
  const [note, setNote] = useState('');
  const [actionError, setActionError] = useState(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [refundOpen, setRefundOpen] = useState(false);
  const [refundBusy, setRefundBusy] = useState(false);
  const [refundError, setRefundError] = useState(null);
  const [refundAction, setRefundAction] = useState(null);
  const [refundNote, setRefundNote] = useState('');
  const [refundActionError, setRefundActionError] = useState(null);
  const [refundActionBusy, setRefundActionBusy] = useState(false);

  const load = useCallback(
    async ({ silent = false } = {}) => {
      if (silent) setRefreshing(true);
      else {
        setStatus('loading');
        setLoadError(null);
      }
      try {
        const data = await adminService.getOrder(id);
        setOrder(data);
        setStatus('ready');
      } catch (error) {
        if (!silent) {
          setLoadError(getApiError(error));
          setStatus('error');
        }
      } finally {
        setRefreshing(false);
      }
    },
    [id],
  );

  useEffect(() => {
    setOrder(null);
    load();
  }, [load]);

  const refreshSilently = useCallback(() => load({ silent: true }), [load]);
  useRealtimeEvent('order:status-updated', (payload) => {
    if (payload?.orderId && payload.orderId !== id) return;
    refreshSilently();
  });
  useRealtimeEvent('order:payment-updated', (payload) => {
    if (payload?.orderId && payload.orderId !== id) return;
    refreshSilently();
  });

  const openOrderAction = (action) => {
    setOrderAction(action);
    setNote('');
    setActionError(null);
  };

  const handleOrderAction = async (event) => {
    event.preventDefault();
    if (!order || !orderAction || actionBusy) return;
    setActionBusy(true);
    setActionError(null);
    try {
      const updated = await adminService.updateOrderStatus(order.id, {
        status: orderAction.status,
        ...(note.trim() ? { note: note.trim() } : {}),
      });
      setOrder(updated);
      setOrderAction(null);
      toast.success(`Order moved to ${orderAction.label.toLowerCase()}.`);
    } catch (error) {
      const apiError = getApiError(error);
      setActionError(apiError.message || 'This status change could not be completed.');
      if ([404, 409, 422].includes(apiError.status)) load({ silent: true });
    } finally {
      setActionBusy(false);
    }
  };

  const handleCreateRefund = async ({ amount, reason }) => {
    if (!order || refundBusy) return;
    setRefundBusy(true);
    setRefundError(null);
    try {
      await adminService.createRefund(order.id, {
        ...(amount != null ? { amount } : {}),
        reason,
      });
      setRefundOpen(false);
      toast.success('Refund request created.');
      await load({ silent: true });
    } catch (error) {
      setRefundError(getApiError(error).message || 'The refund request could not be created.');
    } finally {
      setRefundBusy(false);
    }
  };

  const openRefundAction = (refund, action) => {
    setRefundAction({ refund, action });
    setRefundNote('');
    setRefundActionError(null);
  };

  const handleRefundAction = async (event) => {
    event.preventDefault();
    if (!refundAction || refundActionBusy) return;
    const { refund, action } = refundAction;
    const trimmed = refundNote.trim();
    if (action.status === 'REJECTED' && trimmed.length < 3) {
      setRefundActionError('Add a short note explaining why the refund is rejected (at least 3 characters).');
      return;
    }
    setRefundActionBusy(true);
    setRefundActionError(null);
    try {
      await adminService.updateRefund(refund.id, {
        status: action.status,
        ...(trimmed ? { note: trimmed } : {}),
      });
      setRefundAction(null);
      toast.success(
        action.status === 'APPROVED'
          ? 'Refund approved.'
          : action.status === 'REJECTED'
            ? 'Refund rejected.'
            : 'Refund processed.',
      );
      await load({ silent: true });
    } catch (error) {
      const apiError = getApiError(error);
      setRefundActionError(apiError.message || 'This refund action could not be completed.');
      if ([404, 409, 422].includes(apiError.status)) load({ silent: true });
    } finally {
      setRefundActionBusy(false);
    }
  };

  if (status === 'loading') return <PageLoader label="Loading order…" />;

  if (status === 'error') {
    const notFound = loadError?.status === 404;
    return (
      <div>
        <Link
          to="/admin/orders"
          className="inline-flex items-center gap-1.5 text-sm font-bold text-brand-700 hover:text-brand-900"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          All orders
        </Link>
        {notFound ? (
          <EmptyState
            className="mt-5"
            icon={Package}
            title="Order not found"
            description="This order does not exist."
            action={
              <Link to="/admin/orders" className={buttonClasses()}>
                Back to orders
              </Link>
            }
          />
        ) : (
          <AdminErrorState
            className="mt-5"
            title="We couldn't load this order"
            error={loadError}
            onRetry={() => load()}
          />
        )}
      </div>
    );
  }

  if (!order) return null;

  const actions = getAdminOrderActions(order);
  const items = Array.isArray(order.items) ? order.items : [];
  const payments = Array.isArray(order.payments) ? order.payments : [];
  const refunds = Array.isArray(order.refunds) ? order.refunds : [];
  const history = Array.isArray(order.statusHistory) ? order.statusHistory : [];
  const addressLines = formatAddressLines(order.shipping);
  const canCreateRefund = payments.some((payment) =>
    ['PAID', 'PARTIALLY_REFUNDED'].includes(payment.status),
  );

  return (
    <div className="space-y-5">
      <Link
        to="/admin/orders"
        className="inline-flex items-center gap-1.5 text-sm font-bold text-brand-700 hover:text-brand-900"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        All orders
      </Link>

      <AdminPageHeader
        eyebrow="Order details"
        title={order.orderNumber}
        description={`Placed ${formatDateTime(order.createdAt)} by ${order.buyer?.fullName || 'Customer'}`}
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => load({ silent: true })}
              loading={refreshing}
              loadingText="Refreshing…"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Refresh
            </Button>
            {actions.map((action) => (
              <Button
                key={action.status}
                size="sm"
                variant={
                  action.variant === 'outlineDanger'
                    ? 'outlineDanger'
                    : action.variant === 'primary'
                      ? 'primary'
                      : 'secondary'
                }
                onClick={() => openOrderAction(action)}
              >
                {action.label}
              </Button>
            ))}
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <OrderStatusBadge status={order.status} />
        <PaymentStatusBadge status={order.paymentStatus} />
        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
          {PAYMENT_METHOD_LABELS[order.paymentMethod] || order.paymentMethod}
        </span>
        {actions.length === 0 ? (
          <span className="text-xs font-medium text-slate-500">
            No admin status transitions are available for this state.
          </span>
        ) : null}
      </div>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,0.7fr)]">
        <div className="space-y-5">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-6">
            <h2 className="flex items-center gap-2 text-lg font-extrabold tracking-tight text-slate-900">
              <Package className="h-5 w-5 text-brand-700" aria-hidden="true" />
              Items ({items.length})
            </h2>
            {items.length === 0 ? (
              <p className="mt-3 text-sm text-slate-600">This order has no item snapshots.</p>
            ) : (
              <ul className="mt-4 divide-y divide-slate-100">
                {items.map((item) => (
                  <li key={item.id} className="flex gap-3 py-3 first:pt-0 last:pb-0">
                    <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
                      <SafeImage src={item.imageSnapshot || item.product?.image} alt="" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-slate-900">
                        {item.product ? (
                          <Link
                            to={`/admin/products/${item.productId}`}
                            className="hover:text-brand-700"
                          >
                            {item.titleSnapshot}
                          </Link>
                        ) : (
                          item.titleSnapshot
                        )}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {getConditionLabel(item.conditionSnapshot)} · Qty {item.quantity} ·{' '}
                        {formatPrice(item.priceSnapshot)} each
                      </p>
                      {item.review ? (
                        <p className="mt-1 text-xs text-slate-500">
                          Review: {item.review.status?.toLowerCase()} · {item.review.rating}/5
                        </p>
                      ) : null}
                    </div>
                    <p className="shrink-0 text-sm font-bold text-slate-900">
                      {formatPrice(item.subtotal)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-6">
            <h2 className="flex items-center gap-2 text-lg font-extrabold tracking-tight text-slate-900">
              <Truck className="h-5 w-5 text-brand-700" aria-hidden="true" />
              Shipping and notes
            </h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  Delivery address
                </h3>
                {addressLines.length === 0 ? (
                  <p className="mt-1.5 text-sm text-slate-600">No shipping details recorded.</p>
                ) : (
                  <address className="mt-1.5 space-y-0.5 text-sm not-italic leading-relaxed text-slate-700">
                    {addressLines.map((line, index) => (
                      <span key={`${line}-${index}`} className="block">
                        {line}
                      </span>
                    ))}
                  </address>
                )}
              </div>
              <div className="space-y-3">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                    Customer note
                  </h3>
                  <p className="mt-1 text-sm leading-relaxed text-slate-700">
                    {order.notes || 'No customer note.'}
                  </p>
                </div>
                {order.cancelReason ? (
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wide text-red-600">
                      Cancellation reason
                    </h3>
                    <p className="mt-1 text-sm leading-relaxed text-slate-700">{order.cancelReason}</p>
                  </div>
                ) : null}
                {order.returnReason ? (
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wide text-orange-600">
                      Return reason
                    </h3>
                    <p className="mt-1 text-sm leading-relaxed text-slate-700">{order.returnReason}</p>
                  </div>
                ) : null}
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-6">
            <h2 className="text-lg font-extrabold tracking-tight text-slate-900">Status history</h2>
            {history.length === 0 ? (
              <p className="mt-3 text-sm text-slate-600">No status history recorded.</p>
            ) : (
              <ol className="mt-4 space-y-3">
                {history.map((entry) => (
                  <li key={entry.id} className="border-b border-slate-100 pb-3 last:border-b-0 last:pb-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {entry.fromStatus ? (
                          <OrderStatusBadge status={entry.fromStatus} />
                        ) : (
                          <span className="text-xs text-slate-500">Created</span>
                        )}
                        <span className="text-slate-400" aria-hidden="true">
                          →
                        </span>
                        <OrderStatusBadge status={entry.toStatus} />
                      </div>
                      <time className="text-[11px] text-slate-400">
                        {formatDateTime(entry.createdAt)}
                      </time>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      By {entry.changedBy?.fullName || 'System'}
                      {entry.changedBy?.role ? ` (${entry.changedBy.role})` : ''}
                    </p>
                    {entry.note ? (
                      <p className="mt-1 text-xs leading-relaxed text-slate-600">{entry.note}</p>
                    ) : null}
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>

        <div className="space-y-5">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
            <h2 className="text-base font-extrabold text-slate-900">Payment summary</h2>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-slate-500">Subtotal</dt>
                <dd className="font-semibold text-slate-900">{formatPrice(order.subtotal)}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-slate-500">Delivery fee</dt>
                <dd className="font-semibold text-slate-900">{formatPrice(order.deliveryFee)}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-slate-500">Discount</dt>
                <dd className="font-semibold text-slate-900">{formatPrice(order.discount)}</dd>
              </div>
              <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-2">
                <dt className="font-bold text-slate-700">Order total</dt>
                <dd className="text-base font-extrabold text-slate-900">{formatPrice(order.total)}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-slate-500">Commission ({Number(order.commissionRate) * 100}%)</dt>
                <dd className="font-semibold text-slate-900">{formatPrice(order.commissionAmount)}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-slate-500">Seller earning</dt>
                <dd className="font-semibold text-slate-900">{formatPrice(order.sellerEarning)}</dd>
              </div>
            </dl>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
            <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900">
              <UserRound className="h-4 w-4 text-brand-700" aria-hidden="true" />
              Buyer and seller
            </h2>
            <div className="mt-3 space-y-3 text-sm">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Buyer</p>
                <Link to={`/admin/users/${order.buyerId}`} className="font-bold text-brand-700 hover:underline">
                  {order.buyer?.fullName || 'Customer'}
                </Link>
                <p className="break-all text-xs text-slate-500">{order.buyer?.email || '—'}</p>
                <p className="text-xs text-slate-500">{order.buyer?.phone || '—'}</p>
              </div>
              <div className="border-t border-slate-100 pt-3">
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Seller</p>
                <Link to={`/admin/users/${order.sellerId}`} className="font-bold text-brand-700 hover:underline">
                  {order.seller?.salespersonProfile?.businessName ||
                    order.seller?.fullName ||
                    'Seller'}
                </Link>
                <p className="break-all text-xs text-slate-500">{order.seller?.email || '—'}</p>
                <p className="text-xs text-slate-500">{order.seller?.phone || '—'}</p>
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
            <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900">
              <CreditCard className="h-4 w-4 text-brand-700" aria-hidden="true" />
              Payments
            </h2>
            {payments.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500">No payment records.</p>
            ) : (
              <ul className="mt-3 space-y-3">
                {payments.map((payment) => (
                  <li key={payment.id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-bold text-slate-900">{formatPrice(payment.amount)}</p>
                      <AdminStatusBadge status={payment.status} />
                    </div>
                    <p className="mt-1 text-xs text-slate-600">
                      {PAYMENT_METHOD_LABELS[payment.method] || payment.method} · {payment.provider}
                    </p>
                    <p className="mt-0.5 break-all text-[11px] text-slate-500">
                      Ref: {payment.providerReference || '—'}
                    </p>
                    {payment.paidAt ? (
                      <p className="text-[11px] text-slate-500">Paid {formatDateTime(payment.paidAt)}</p>
                    ) : null}
                    {payment.failureReason ? (
                      <p className="mt-1 text-xs text-red-700">Failed: {payment.failureReason}</p>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900">
                <RotateCcw className="h-4 w-4 text-brand-700" aria-hidden="true" />
                Refunds
              </h2>
              {canCreateRefund ? (
                <Button
                  size="sm"
                  onClick={() => {
                    setRefundError(null);
                    setRefundOpen(true);
                  }}
                >
                  Create refund
                </Button>
              ) : null}
            </div>
            {!canCreateRefund ? (
              <p className="mt-2 text-xs leading-relaxed text-slate-500">
                Refund requests can be created once the order has a captured payment.
              </p>
            ) : null}
            {refunds.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500">No refund requests for this order.</p>
            ) : (
              <ul className="mt-3 space-y-3">
                {refunds.map((refund) => (
                  <li key={refund.id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-bold text-slate-900">{formatPrice(refund.amount)}</p>
                      <RefundStatusBadge status={refund.status} />
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">{refund.reason}</p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      Requested {formatDateTime(refund.createdAt)}
                    </p>
                    {getRefundActions(refund).length > 0 ? (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {getRefundActions(refund).map((action) => (
                          <button
                            key={action.status}
                            type="button"
                            onClick={() => openRefundAction(refund, action)}
                            className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                              action.variant === 'outlineDanger'
                                ? 'border-red-200 bg-white text-red-700 hover:bg-red-50'
                                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            {action.label}
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
            {refunds.length > 0 ? (
              <Link
                to={`/admin/refunds?orderId=${order.id}`}
                className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-brand-700 hover:text-brand-900"
              >
                Manage refunds
              </Link>
            ) : null}
          </section>

          <AdminDetailGrid>
            <AdminDetailItem label="Order ID">{order.id}</AdminDetailItem>
            <AdminDetailItem label="Updated">{formatDateTime(order.updatedAt)}</AdminDetailItem>
          </AdminDetailGrid>
        </div>
      </div>

      <Modal
        open={Boolean(orderAction)}
        title={orderAction ? `${orderAction.label}?` : 'Update order'}
        description={orderAction ? getAdminOrderActionDescription(orderAction) : ''}
        onClose={() => {
          if (!actionBusy) setOrderAction(null);
        }}
      >
        <form onSubmit={handleOrderAction} noValidate>
          {actionError ? (
            <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
              {actionError}
            </p>
          ) : null}
          <label htmlFor="admin-order-note" className="block text-sm font-semibold text-slate-800">
            Note for the status history{' '}
            <span className="text-xs font-normal text-slate-400">Optional</span>
          </label>
          <textarea
            id="admin-order-note"
            rows={3}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            maxLength={500}
            disabled={actionBusy}
            placeholder="Add context for the customer, seller or audit trail."
            className="mt-1.5 block w-full resize-y rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 disabled:bg-slate-50"
          />
          <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => setOrderAction(null)} disabled={actionBusy}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant={orderAction?.variant === 'outlineDanger' ? 'danger' : 'primary'}
              loading={actionBusy}
              loadingText="Updating…"
            >
              {orderAction?.label || 'Confirm'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(refundAction)}
        title={refundAction ? `${refundAction.action.label}?` : 'Update refund'}
        description={
          refundAction?.action.status === 'APPROVED'
            ? 'The refund becomes APPROVED and awaits processing.'
            : refundAction?.action.status === 'REJECTED'
              ? 'The refund is closed as rejected and the customer is notified.'
              : 'Processing sends the refund through the original payment provider and updates the order and payment status on success.'
        }
        onClose={() => {
          if (!refundActionBusy) setRefundAction(null);
        }}
      >
        <form onSubmit={handleRefundAction} noValidate>
          {refundActionError ? (
            <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
              {refundActionError}
            </p>
          ) : null}
          <label htmlFor="admin-order-refund-note" className="block text-sm font-semibold text-slate-800">
            Note{' '}
            {refundAction?.action.status === 'REJECTED' ? (
              <span className="text-red-500">*</span>
            ) : (
              <span className="text-xs font-normal text-slate-400">Optional</span>
            )}
          </label>
          <textarea
            id="admin-order-refund-note"
            rows={3}
            value={refundNote}
            onChange={(event) => setRefundNote(event.target.value)}
            maxLength={500}
            disabled={refundActionBusy}
            placeholder={
              refundAction?.action.status === 'REJECTED'
                ? 'Explain why this refund is being rejected.'
                : 'Optional note for the audit log and customer.'
            }
            className="mt-1.5 block w-full resize-y rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 disabled:bg-slate-50"
          />
          <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => setRefundAction(null)} disabled={refundActionBusy}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant={refundAction?.action.status === 'REJECTED' ? 'danger' : 'primary'}
              loading={refundActionBusy}
              loadingText="Updating…"
            >
              {refundAction?.action.label || 'Confirm'}
            </Button>
          </div>
        </form>
      </Modal>

      <RefundCreateDialog
        open={refundOpen}
        busy={refundBusy}
        error={refundError}
        onClose={() => setRefundOpen(false)}
        onSubmit={handleCreateRefund}
      />
    </div>
  );
}
