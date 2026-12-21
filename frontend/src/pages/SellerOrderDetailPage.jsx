import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Package,
  PackageSearch,
  Phone,
  RefreshCw,
  Truck,
  Wallet,
} from 'lucide-react';
import Alert from '../components/ui/Alert';
import Button, { buttonClasses } from '../components/ui/Button';
import EmptyState from '../components/ui/EmptyState';
import Modal from '../components/ui/Modal';
import { Skeleton } from '../components/ui/Loading';
import SafeImage from '../components/ui/SafeImage';
import { useToast } from '../components/ui/ToastProvider';
import { OrderStatusBadge, PaymentStatusBadge } from '../components/customer/StatusBadges';
import { getApiError } from '../lib/errors';
import { formatDateTime } from '../lib/format';
import { formatPrice, getConditionLabel } from '../lib/marketplace';
import {
  PAYMENT_METHOD_LABELS,
  formatAddressLines,
} from '../lib/orders';
import { getActionDescription, getSellerActions } from '../lib/seller';
import { useRealtimeEvent } from '../lib/useRealtime';
import { sellerService } from '../services/sellerService';

function DetailSkeleton() {
  return (
    <div role="status" aria-label="Loading order" className="space-y-4">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="mt-3 h-7 w-64 max-w-full" />
      </div>
      <div className="h-56 rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
        <Skeleton className="h-5 w-36" />
        <Skeleton className="mt-4 h-3 w-full" />
      </div>
    </div>
  );
}

function ActionDialog({ action, busy, error, onClose, onConfirm }) {
  const [note, setNote] = useState('');

  useEffect(() => {
    setNote('');
  }, [action]);

  if (!action) return null;

  return (
    <Modal
      open={Boolean(action)}
      title={`${action.label}?`}
      description={getActionDescription(action)}
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (!busy) onConfirm(note.trim());
        }}
        noValidate
      >
        {error ? (
          <Alert variant="error" className="mb-4">
            {error}
          </Alert>
        ) : null}
        <label htmlFor="seller-status-note" className="block text-sm font-semibold text-slate-800">
          Note for the status history <span className="text-xs font-normal text-slate-400">Optional</span>
        </label>
        <textarea
          id="seller-status-note"
          rows={3}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          maxLength={500}
          disabled={busy}
          placeholder="Add context for the customer or your records."
          className="mt-1.5 block w-full resize-y rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 disabled:bg-slate-50"
        />
        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant={action.variant === 'outlineDanger' ? 'danger' : 'primary'}
            loading={busy}
            loadingText="Updating…"
          >
            {action.label}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export default function SellerOrderDetailPage() {
  const { id } = useParams();
  const toast = useToast();
  const [order, setOrder] = useState(null);
  const [status, setStatus] = useState('loading');
  const [loadError, setLoadError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [action, setAction] = useState(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState(null);
  const requestRef = useRef(0);

  const fetchOrder = useCallback(
    async ({ silent = false } = {}) => {
      const requestId = requestRef.current + 1;
      requestRef.current = requestId;
      if (silent) setRefreshing(true);
      else {
        setStatus('loading');
        setLoadError(null);
      }
      try {
        const data = await sellerService.getOrder(id);
        if (requestRef.current !== requestId) return;
        setOrder(data);
        setStatus('ready');
      } catch (error) {
        if (requestRef.current !== requestId) return;
        if (!silent) {
          setLoadError(getApiError(error));
          setStatus('error');
        }
      } finally {
        if (requestRef.current === requestId) setRefreshing(false);
      }
    },
    [id],
  );

  useEffect(() => {
    setOrder(null);
    setAction(null);
    setActionError(null);
    fetchOrder();
  }, [fetchOrder]);

  useRealtimeEvent('order:status-updated', (payload) => {
    if (payload?.orderId && payload.orderId !== id) return;
    fetchOrder({ silent: true });
  });
  useRealtimeEvent('order:payment-updated', (payload) => {
    if (payload?.orderId && payload.orderId !== id) return;
    fetchOrder({ silent: true });
  });

  const handleConfirm = async (note) => {
    if (!action || actionBusy) return;
    setActionBusy(true);
    setActionError(null);
    try {
      const updated = await sellerService.updateOrderStatus(id, {
        status: action.status,
        ...(note ? { note } : {}),
      });
      setOrder(updated);
      setAction(null);
      toast.success(`Order updated to ${updated.status.replaceAll('_', ' ').toLowerCase()}.`);
    } catch (error) {
      const apiError = getApiError(error);
      setActionError(apiError.message || 'This status change could not be completed.');
      if ([404, 409, 422].includes(apiError.status)) fetchOrder({ silent: true });
    } finally {
      setActionBusy(false);
    }
  };

  if (status === 'loading') return <DetailSkeleton />;

  if (status === 'error') {
    const notFound = loadError?.status === 404;
    return (
      <div>
        <Link
          to="/seller/orders"
          className="inline-flex items-center gap-1.5 text-sm font-bold text-brand-700 hover:text-brand-900"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          All orders
        </Link>
        {notFound ? (
          <EmptyState
            className="mt-5"
            icon={PackageSearch}
            title="Order not found"
            description="This order does not exist or does not contain your products."
            action={
              <Link to="/seller/orders" className={buttonClasses({ variant: 'primary' })}>
                Back to orders
              </Link>
            }
          />
        ) : (
          <Alert variant="error" title="We couldn't load this order" className="mt-5">
            {loadError?.message || 'Please try again.'}
            <div className="mt-3">
              <Button variant="secondary" size="sm" onClick={() => fetchOrder()}>
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                Try again
              </Button>
            </div>
          </Alert>
        )}
      </div>
    );
  }

  if (!order) return null;

  const actions = getSellerActions(order);
  const items = Array.isArray(order.items) ? order.items : [];
  const addressLines = formatAddressLines(order.shipping);
  const history = Array.isArray(order.statusHistory) ? order.statusHistory : [];
  const buyerName = order.buyer?.fullName || 'Customer';

  return (
    <div className="space-y-5">
      <Link
        to="/seller/orders"
        className="inline-flex items-center gap-1.5 text-sm font-bold text-brand-700 hover:text-brand-900"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        All orders
      </Link>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-700">Order details</p>
            <h1 className="mt-1 break-words text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
              {order.orderNumber}
            </h1>
            <p className="mt-1.5 text-sm text-slate-600">
              Placed {formatDateTime(order.createdAt)} by {buyerName}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <OrderStatusBadge status={order.status} />
              <PaymentStatusBadge status={order.paymentStatus} />
              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                {PAYMENT_METHOD_LABELS[order.paymentMethod] || order.paymentMethod}
              </span>
              <button
                type="button"
                onClick={() => fetchOrder({ silent: true })}
                disabled={refreshing}
                className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
                {refreshing ? 'Refreshing…' : 'Refresh'}
              </button>
            </div>
          </div>

          {actions.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {actions.map((item) => (
                <Button
                  key={item.status}
                  variant={item.variant === 'outlineDanger' ? 'outlineDanger' : 'primary'}
                  onClick={() => {
                    setActionError(null);
                    setAction(item);
                  }}
                >
                  {item.label}
                </Button>
              ))}
            </div>
          ) : (
            <p className="text-xs font-medium text-slate-500">
              No seller actions are available for this status.
            </p>
          )}
        </div>
      </section>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,0.65fr)]">
        <div className="space-y-5">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-6">
            <h2 className="flex items-center gap-2 text-lg font-extrabold tracking-tight text-slate-900">
              <Package className="h-5 w-5 text-brand-700" aria-hidden="true" />
              Items to fulfill
            </h2>
            <ul className="mt-4 divide-y divide-slate-100">
              {items.map((item) => {
                const image = item.imageSnapshot || item.product?.image || null;
                return (
                  <li key={item.id} className="flex gap-3 py-3 first:pt-0 last:pb-0">
                    <span className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-slate-100">
                      {image ? (
                        <SafeImage src={image} alt={item.titleSnapshot} />
                      ) : (
                        <span className="flex h-full w-full items-center justify-center text-slate-300">
                          <Package className="h-6 w-6" aria-hidden="true" />
                        </span>
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="break-words text-sm font-bold text-slate-900">
                        {item.titleSnapshot}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {getConditionLabel(item.conditionSnapshot)} · Qty {item.quantity} ·{' '}
                        {formatPrice(item.priceSnapshot)} each
                      </p>
                    </div>
                    <p className="shrink-0 text-sm font-extrabold text-slate-900">
                      {formatPrice(item.subtotal)}
                    </p>
                  </li>
                );
              })}
            </ul>

            <dl className="mt-5 space-y-2 border-t border-slate-200 pt-4 text-sm">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-slate-600">Product subtotal</dt>
                <dd className="font-semibold text-slate-900">{formatPrice(order.subtotal)}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-slate-600">Delivery fee</dt>
                <dd className="font-semibold text-slate-900">
                  {Number(order.deliveryFee) === 0 ? 'Free' : formatPrice(order.deliveryFee)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-slate-600">
                  Platform commission ({Math.round(Number(order.commissionRate) * 100)}%)
                </dt>
                <dd className="font-semibold text-slate-900">− {formatPrice(order.commissionAmount)}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-slate-600">Order total paid by customer</dt>
                <dd className="font-semibold text-slate-900">{formatPrice(order.total)}</dd>
              </div>
              <div className="flex items-center justify-between gap-3 border-t border-slate-200 pt-2 text-base">
                <dt className="font-extrabold text-slate-900">Your earning</dt>
                <dd className="font-extrabold text-emerald-700">{formatPrice(order.sellerEarning)}</dd>
              </div>
            </dl>
            <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
              Commission is set by the platform on the product subtotal. Sellers cannot change
              payment or commission records.
            </p>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-6">
            <h2 className="flex items-center gap-2 text-lg font-extrabold tracking-tight text-slate-900">
              <Truck className="h-5 w-5 text-brand-700" aria-hidden="true" />
              Status history
            </h2>
            {history.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">No status history recorded yet.</p>
            ) : (
              <ol className="mt-4 space-y-4 border-l border-slate-200 pl-4">
                {[...history].reverse().map((entry) => (
                  <li key={entry.id} className="relative">
                    <span
                      className="absolute -left-[22px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-brand-500"
                      aria-hidden="true"
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <OrderStatusBadge status={entry.toStatus} />
                      <time dateTime={entry.createdAt} className="text-xs font-medium text-slate-500">
                        {formatDateTime(entry.createdAt)}
                      </time>
                    </div>
                    {entry.note ? (
                      <p className="mt-1 text-xs leading-relaxed text-slate-600">{entry.note}</p>
                    ) : null}
                    {entry.changedBy ? (
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        Updated by {entry.changedBy.fullName || 'system'}
                      </p>
                    ) : null}
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>

        <div className="space-y-5">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
            <h2 className="flex items-center gap-2 text-base font-extrabold tracking-tight text-slate-900">
              <Wallet className="h-4 w-4 text-brand-700" aria-hidden="true" />
              Buyer and delivery
            </h2>
            <div className="mt-3 space-y-2 text-sm text-slate-700">
              <p className="font-bold text-slate-900">{buyerName}</p>
              {order.buyer?.email ? <p className="break-all text-xs text-slate-500">{order.buyer.email}</p> : null}
              {order.shipping?.phone ? (
                <p className="inline-flex items-center gap-1.5 text-xs text-slate-600">
                  <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                  {order.shipping.phone}
                </p>
              ) : null}
              <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-xs leading-relaxed text-slate-600">
                {addressLines.length > 0
                  ? addressLines.map((line) => <span key={line} className="block">{line}</span>)
                  : 'No delivery address recorded.'}
              </div>
              {order.notes ? (
                <p className="rounded-xl bg-slate-50 px-3.5 py-3 text-xs leading-relaxed text-slate-600">
                  <span className="font-bold text-slate-800">Customer notes:</span> {order.notes}
                </p>
              ) : null}
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
            <h2 className="text-base font-extrabold tracking-tight text-slate-900">Payment status</h2>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-slate-500">Method</dt>
                <dd className="font-semibold text-slate-900">
                  {PAYMENT_METHOD_LABELS[order.paymentMethod] || order.paymentMethod}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-slate-500">State</dt>
                <dd>
                  <PaymentStatusBadge status={order.paymentStatus} />
                </dd>
              </div>
            </dl>
            {order.paymentMethod === 'ONLINE' && order.paymentStatus !== 'PAID' ? (
              <Alert variant="warning" className="mt-3">
                This online order is not paid yet. Wait for the payment to complete before
                fulfilling it.
              </Alert>
            ) : null}
          </section>
        </div>
      </div>

      <ActionDialog
        action={action}
        busy={actionBusy}
        error={actionError}
        onClose={() => {
          setAction(null);
          setActionError(null);
        }}
        onConfirm={handleConfirm}
      />
    </div>
  );
}
