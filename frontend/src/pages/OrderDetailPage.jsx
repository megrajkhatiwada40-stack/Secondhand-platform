import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Ban,
  CheckCircle2,
  Circle,
  Clock,
  CreditCard,
  FileText,
  MapPin,
  Package,
  PackageSearch,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Star,
  Store,
  Truck,
  Wallet,
  XCircle,
} from 'lucide-react';
import Alert from '../components/ui/Alert';
import Avatar from '../components/ui/Avatar';
import Breadcrumbs from '../components/ui/Breadcrumbs';
import Button, { buttonClasses } from '../components/ui/Button';
import EmptyState from '../components/ui/EmptyState';
import Modal from '../components/ui/Modal';
import { PageLoader, Skeleton } from '../components/ui/Loading';
import RatingStars from '../components/ui/RatingStars';
import SafeImage from '../components/ui/SafeImage';
import { useToast } from '../components/ui/ToastProvider';
import ContactSellerButton from '../components/marketplace/ContactSellerButton';
import ReviewModal from '../components/customer/ReviewModal';
import {
  OrderStatusBadge,
  PaymentStatusBadge,
  RefundStatusBadge,
  ReviewStatusBadge,
} from '../components/customer/StatusBadges';
import { cx } from '../lib/cx';
import { getApiError } from '../lib/errors';
import { formatDateTime } from '../lib/format';
import {
  formatPrice,
  getConditionLabel,
  getSellerPath,
} from '../lib/marketplace';
import {
  ORDER_PROGRESS_STEPS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  REFUND_STATUS_LABELS,
  canCancelOrder,
  canConfirmDelivery,
  canDisputeOrder,
  canPayOnline,
  canReturnOrder,
  canReviewOrderItem,
  formatAddressLines,
  getOrderSellerName,
} from '../lib/orders';
import { navigateToExternal } from '../lib/navigation';
import { useRealtimeEvent } from '../lib/useRealtime';
import { customerService } from '../services/customerService';

const REFUND_EXPLANATIONS = {
  PENDING: 'Waiting for an admin to review this refund request.',
  APPROVED: 'Approved and waiting to be processed.',
  PROCESSING: 'The refund is being sent to the payment provider.',
  PROCESSED: 'The refund has been completed.',
  REJECTED: 'This refund request was rejected.',
};

function ActionModal({
  open,
  title,
  description,
  confirmLabel,
  confirmVariant = 'primary',
  showReason = true,
  reasonLabel = 'Reason',
  reasonOptional = false,
  requireReason = false,
  minLength = 0,
  maxLength = 500,
  placeholder = '',
  error = null,
  busy = false,
  children = null,
  onClose,
  onConfirm,
}) {
  const [reason, setReason] = useState('');
  const [localError, setLocalError] = useState(null);

  useEffect(() => {
    if (open) {
      setReason('');
      setLocalError(null);
    }
  }, [open]);

  const handleSubmit = (event) => {
    event.preventDefault();
    if (busy) return;
    const trimmed = reason.trim();
    if (requireReason && trimmed.length < minLength) {
      setLocalError(
        minLength > 1
          ? `Please write at least ${minLength} characters.`
          : 'Please give a reason.',
      );
      return;
    }
    if (trimmed.length > maxLength) {
      setLocalError(`Reason must be at most ${maxLength} characters.`);
      return;
    }
    setLocalError(null);
    onConfirm(showReason ? trimmed : undefined);
  };

  return (
    <Modal
      open={open}
      title={title}
      description={description}
      onClose={() => {
        if (!busy) onClose?.();
      }}
    >
      <form onSubmit={handleSubmit} noValidate>
        {error ? (
          <Alert variant="error" className="mb-4">
            {error}
          </Alert>
        ) : null}
        {children}

        {showReason ? (
          <div>
            <label htmlFor="order-action-reason" className="block text-sm font-semibold text-slate-800">
              {reasonLabel}{' '}
              {reasonOptional ? (
                <span className="ml-1 text-xs font-normal text-slate-400">Optional</span>
              ) : (
                <span className="text-red-500">*</span>
              )}
            </label>
            <textarea
              id="order-action-reason"
              rows={4}
              value={reason}
              onChange={(event) => {
                setReason(event.target.value);
                if (localError) setLocalError(null);
              }}
              maxLength={maxLength}
              disabled={busy}
              placeholder={placeholder}
              className="mt-1.5 block w-full resize-y rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 disabled:bg-slate-50"
              aria-describedby="order-action-reason-help"
            />
            <div
              id="order-action-reason-help"
              className="mt-1.5 flex items-center justify-between gap-3 text-[11px]"
            >
              <span role={localError ? 'alert' : undefined} className="font-medium text-red-600">
                {localError || ''}
              </span>
              <span className="ml-auto shrink-0 text-slate-500">
                {reason.length} / {maxLength}
              </span>
            </div>
          </div>
        ) : null}

        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            {showReason ? 'Keep order' : 'Not yet'}
          </Button>
          <Button
            type="submit"
            variant={confirmVariant}
            loading={busy}
            loadingText="Please wait…"
          >
            {confirmLabel}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function OrderSkeleton() {
  return (
    <div role="status" aria-label="Loading order" className="space-y-5">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="mt-3 h-7 w-64 max-w-full" />
        <Skeleton className="mt-3 h-4 w-48" />
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,0.6fr)]">
        <div className="space-y-4">
          <div className="h-44 rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="mt-4 h-3 w-full" />
            <Skeleton className="mt-2 h-3 w-4/5" />
          </div>
          <div className="h-64 rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
            <Skeleton className="h-5 w-36" />
            <Skeleton className="mt-4 h-3 w-full" />
          </div>
        </div>
        <div className="space-y-4">
          <div className="h-52 rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
            <Skeleton className="h-5 w-32" />
            <Skeleton className="mt-4 h-3 w-full" />
          </div>
        </div>
      </div>
      <span className="sr-only">Loading order details…</span>
    </div>
  );
}

function ProgressTracker({ order }) {
  const stepIndex = ORDER_PROGRESS_STEPS.findIndex((step) => step.status === order.status);
  const history = Array.isArray(order.statusHistory) ? order.statusHistory : [];
  const isSpecial = stepIndex === -1;

  let reachedIndex = stepIndex;
  if (isSpecial) {
    reachedIndex = -1;
    history.forEach((entry) => {
      const idx = ORDER_PROGRESS_STEPS.findIndex((step) => step.status === entry.toStatus);
      if (idx > reachedIndex) reachedIndex = idx;
    });
    if (order.deliveredAt) reachedIndex = ORDER_PROGRESS_STEPS.length - 1;
  }

  const specialContent = {
    CANCELLED: {
      tone: 'bg-red-50 text-red-700 ring-red-200',
      icon: Ban,
      text: 'This order was cancelled. Any captured payment is refunded through the refund workflow.',
    },
    RETURN_REQUESTED: {
      tone: 'bg-orange-50 text-orange-800 ring-orange-200',
      icon: RotateCcw,
      text: 'A return was requested. The seller will review the request.',
    },
    RETURNED: {
      tone: 'bg-orange-50 text-orange-800 ring-orange-200',
      icon: RotateCcw,
      text: 'The item was returned. Any captured payment is refunded through the refund workflow.',
    },
    REFUNDED: {
      tone: 'bg-slate-100 text-slate-700 ring-slate-200',
      icon: Wallet,
      text: 'This order has been fully refunded.',
    },
    DISPUTED: {
      tone: 'bg-rose-50 text-rose-700 ring-rose-200',
      icon: ShieldAlert,
      text: 'This order is under dispute. Our team will review it.',
    },
  }[order.status];

  return (
    <div>
      {isSpecial && specialContent ? (
        <div
          className={cx(
            'mb-4 flex items-start gap-2.5 rounded-xl px-3.5 py-3 text-sm ring-1 ring-inset',
            specialContent.tone,
          )}
        >
          <specialContent.icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p>{specialContent.text}</p>
        </div>
      ) : null}

      <ol className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7">
        {ORDER_PROGRESS_STEPS.map((step, index) => {
          const reached = index <= reachedIndex;
          const current = !isSpecial && index === stepIndex;
          return (
            <li
              key={step.status}
              className={cx(
                'rounded-xl border px-3 py-2.5',
                current
                  ? 'border-brand-500 bg-brand-50'
                  : reached
                    ? 'border-emerald-200 bg-emerald-50/60'
                    : 'border-slate-200 bg-slate-50',
              )}
              aria-current={current ? 'step' : undefined}
            >
              <div className="flex items-center gap-1.5">
                {reached && !current ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                ) : current ? (
                  <Clock className="h-4 w-4 shrink-0 text-brand-700" aria-hidden="true" />
                ) : (
                  <Circle className="h-4 w-4 shrink-0 text-slate-300" aria-hidden="true" />
                )}
                <span
                  className={cx(
                    'text-xs font-bold',
                    current
                      ? 'text-brand-900'
                      : reached
                        ? 'text-emerald-800'
                        : 'text-slate-400',
                  )}
                >
                  {step.label}
                </span>
              </div>
            </li>
          );
        })}
      </ol>

      {history.length > 0 ? (
        <div className="mt-6">
          <h3 className="text-sm font-bold text-slate-900">Status history</h3>
          <ol className="mt-3 space-y-4 border-l border-slate-200 pl-4">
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
        </div>
      ) : null}
    </div>
  );
}

function PaymentReturnBanner({ paymentParam, order, onRefresh, refreshing }) {
  if (!paymentParam) return null;
  const paid = order.paymentStatus === 'PAID';

  if (paymentParam === 'success' && paid) {
    return (
      <Alert variant="success" title="Payment received">
        Your payment was confirmed by the server. The seller can now process your order.
      </Alert>
    );
  }
  if (paymentParam === 'success' && !paid) {
    return (
      <Alert variant="info" title="Confirming your payment">
        We have not received the payment confirmation from the provider yet. This page updates
        automatically, or you can refresh the status.
        <div className="mt-2">
          <Button variant="secondary" size="sm" onClick={onRefresh} loading={refreshing} loadingText="Refreshing…">
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh status
          </Button>
        </div>
      </Alert>
    );
  }
  if (paymentParam === 'failed' || order.paymentStatus === 'FAILED') {
    return (
      <Alert variant="error" title="Payment failed">
        The payment was not completed. Your order is still unpaid — you can try again in the
        payment section below.
      </Alert>
    );
  }
  if (paymentParam === 'error') {
    return (
      <Alert variant="error" title="We couldn't confirm the payment result">
        Check the latest payment status below and try again if the order is still unpaid.
      </Alert>
    );
  }
  return (
    <Alert variant="info" title="Payment is still pending">
      Your order has not been marked as paid yet. Refresh the status or try again below.
    </Alert>
  );
}

export default function OrderDetailPage() {
  const { id } = useParams();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const toast = useToast();
  const paymentParam = searchParams.get('payment');

  const [order, setOrder] = useState(null);
  const [status, setStatus] = useState('loading');
  const [loadError, setLoadError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [settings, setSettings] = useState(null);

  const [dialog, setDialog] = useState(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState(null);

  const [payBusy, setPayBusy] = useState(false);
  const [payError, setPayError] = useState(null);

  const [reviewItem, setReviewItem] = useState(null);

  const requestRef = useRef(0);
  const payRef = useRef(false);

  const fetchOrder = useCallback(
    async ({ silent = false } = {}) => {
      const requestId = requestRef.current + 1;
      requestRef.current = requestId;
      if (!silent) {
        setStatus('loading');
        setLoadError(null);
      } else {
        setRefreshing(true);
      }
      try {
        const data = await customerService.getOrder(id);
        if (requestRef.current !== requestId) return null;
        setOrder(data);
        setStatus('ready');
        setLoadError(null);
        return data;
      } catch (error) {
        if (requestRef.current !== requestId) return null;
        if (!silent) {
          setLoadError(getApiError(error));
          setStatus('error');
        }
        return null;
      } finally {
        if (requestRef.current === requestId) setRefreshing(false);
      }
    },
    [id],
  );

  useEffect(() => {
    setOrder(null);
    setDialog(null);
    setActionError(null);
    setPayError(null);
    setReviewItem(null);
    fetchOrder();
  }, [fetchOrder]);

  useEffect(() => {
    let active = true;
    customerService
      .getPublicSettings()
      .then((data) => {
        if (active) setSettings(data);
      })
      .catch(() => {
        // Return eligibility falls back to the backend check when settings fail.
      });
    return () => {
      active = false;
    };
  }, []);

  const handleOrderRealtime = useCallback(
    (payload) => {
      if (!id) return;
      if (payload?.orderId && payload.orderId !== id) return;
      fetchOrder({ silent: true });
    },
    [id, fetchOrder],
  );

  useRealtimeEvent('order:status-updated', handleOrderRealtime);
  useRealtimeEvent('order:payment-updated', handleOrderRealtime);
  useRealtimeEvent('realtime:connected', handleOrderRealtime);

  const openDialog = (type) => {
    setActionError(null);
    setDialog(type);
  };

  const runAction = async (type, reason) => {
    if (!order || actionBusy) return;
    setActionBusy(true);
    setActionError(null);
    try {
      let updated;
      if (type === 'cancel') {
        updated = await customerService.cancelOrder(order.id, reason?.trim() || undefined);
        toast.success('Your order has been cancelled.');
      } else if (type === 'return') {
        updated = await customerService.requestOrderReturn(order.id, reason.trim());
        toast.success('Your return request has been sent to the seller.');
      } else if (type === 'dispute') {
        updated = await customerService.disputeOrder(order.id, reason.trim());
        toast.success('Your dispute has been submitted.');
      } else if (type === 'confirm-delivery') {
        updated = await customerService.confirmOrderDelivery(order.id);
        toast.success('Delivery confirmed. Thank you!');
      }
      setOrder(updated);
      setDialog(null);
    } catch (error) {
      const apiError = getApiError(error);
      setActionError(apiError.message || 'This action could not be completed.');
      if ([404, 409, 422].includes(apiError.status)) {
        fetchOrder({ silent: true });
      }
    } finally {
      setActionBusy(false);
    }
  };

  const handlePayNow = async () => {
    if (!order || payRef.current) return;
    payRef.current = true;
    setPayBusy(true);
    setPayError(null);
    try {
      const payment = await customerService.initiateOnlinePayment(order.id);
      if (payment?.redirectUrl) {
        // Keep the button locked while the browser navigates to the gateway.
        navigateToExternal(payment.redirectUrl);
        return;
      }
      setPayError('The payment provider did not return a checkout link. Refresh the order and try again.');
      setPayBusy(false);
      payRef.current = false;
    } catch (error) {
      const apiError = getApiError(error);
      if (apiError.code === 'ORDER_ALREADY_PAID') {
        toast.success('This order is already paid.');
        await fetchOrder({ silent: true });
      } else if (
        apiError.code === 'PAYMENT_INITIATION_IN_PROGRESS' ||
        apiError.code === 'PAYMENT_INITIATION_SUPERSEDED'
      ) {
        setPayError(
          'A payment session is already being started for this order. Wait a moment, refresh the status, then try again.',
        );
        fetchOrder({ silent: true });
      } else {
        setPayError(apiError.message || 'The payment could not be started. Please try again.');
        if ([409, 422].includes(apiError.status)) fetchOrder({ silent: true });
      }
      setPayBusy(false);
      payRef.current = false;
    }
  };

  const handleReviewSubmitted = (review) => {
    if (review && reviewItem) {
      setOrder((current) =>
        current
          ? {
              ...current,
              items: current.items.map((item) =>
                item.id === reviewItem.id ? { ...item, review } : item,
              ),
            }
          : current,
      );
      toast.success('Review submitted. It will appear on the product page after moderation.');
    }
    setReviewItem(null);
  };

  const handleReviewConflict = async (apiError) => {
    setReviewItem(null);
    toast.error(apiError.message || 'This item cannot be reviewed again.');
    await fetchOrder({ silent: true });
  };

  const paymentSummary = useMemo(() => {
    if (!order) return null;
    const payments = Array.isArray(order.payments) ? order.payments : [];
    const latest = payments[0] || null;
    const failed = payments.find((payment) => payment.status === 'FAILED') || null;
    const paid = payments.find((payment) => payment.status === 'PAID') || null;
    const pendingOnline = payments.find(
      (payment) => payment.method === 'ONLINE' && payment.status === 'PENDING',
    );
    return { payments, latest, failed, paid, pendingOnline };
  }, [order]);

  if (status === 'loading') {
    return <OrderSkeleton />;
  }

  if (status === 'error') {
    const notFound = loadError?.status === 404;
    return (
      <div>
        <Breadcrumbs
          items={[
            { label: 'Home', to: '/' },
            { label: 'My account', to: '/account' },
            { label: 'Orders', to: '/account/orders' },
            { label: 'Order' },
          ]}
        />
        {notFound ? (
          <EmptyState
            className="mt-6"
            icon={PackageSearch}
            title="Order not found"
            description="This order does not exist or does not belong to your account."
            action={
              <Link to="/account/orders" className={buttonClasses({ variant: 'primary' })}>
                Back to my orders
              </Link>
            }
          />
        ) : (
          <Alert variant="error" title="We couldn't load this order" className="mt-6">
            {loadError?.message || 'Please try again.'}
            <div className="mt-3 flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" onClick={() => fetchOrder()}>
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                Try again
              </Button>
              <Link to="/account/orders" className={buttonClasses({ variant: 'ghost', size: 'sm' })}>
                Back to my orders
              </Link>
            </div>
          </Alert>
        )}
      </div>
    );
  }

  if (!order) return null;

  const showCancel = canCancelOrder(order);
  const showConfirm = canConfirmDelivery(order);
  const showReturn = canReturnOrder(order, settings?.returnWindowDays ?? null);
  const showDispute = canDisputeOrder(order);
  const payable = canPayOnline(order);
  const items = Array.isArray(order.items) ? order.items : [];
  const refunds = Array.isArray(order.refunds) ? order.refunds : [];
  const payments = paymentSummary?.payments || [];
  const addressLines = formatAddressLines(order.shipping);
  const sellerName = getOrderSellerName(order);
  const sellerPath = getSellerPath(order.sellerId);
  const sellerProfile = order.seller?.salespersonProfile;
  const justPlaced = Boolean(location.state?.justPlaced);

  const dialogConfig = {
    cancel: {
      title: 'Cancel this order?',
      description:
        'Cancelling restores the item stock. If you already paid, a refund request is created automatically.',
      confirmLabel: 'Cancel order',
      confirmVariant: 'danger',
      showReason: true,
      reasonLabel: 'Reason for cancelling',
      reasonOptional: true,
      maxLength: 500,
      placeholder: 'Let us know why you are cancelling (optional).',
    },
    return: {
      title: 'Request a return',
      description: `Tell the seller why you want to return this order.${
        settings?.returnWindowDays != null
          ? ` Returns are allowed within ${settings.returnWindowDays} day${settings.returnWindowDays === 1 ? '' : 's'} of delivery.`
          : ''
      }`,
      confirmLabel: 'Request return',
      confirmVariant: 'primary',
      showReason: true,
      reasonLabel: 'Why are you returning this order?',
      requireReason: true,
      minLength: 5,
      maxLength: 1000,
      placeholder: 'Describe the problem with the item.',
    },
    dispute: {
      title: 'Open a dispute',
      description: 'Explain the problem to our team. The order will be marked as disputed.',
      confirmLabel: 'Open dispute',
      confirmVariant: 'danger',
      showReason: true,
      reasonLabel: 'What went wrong with this order?',
      requireReason: true,
      minLength: 3,
      maxLength: 1000,
      placeholder: 'Describe what happened with this order.',
    },
    'confirm-delivery': {
      title: 'Confirm delivery?',
      description:
        'Only confirm after you have received the item. For Cash on Delivery orders, this marks the order as paid.',
      confirmLabel: 'Confirm delivery',
      confirmVariant: 'primary',
      showReason: false,
    },
  }[dialog];

  return (
    <div className="space-y-5">
      <Breadcrumbs
        items={[
          { label: 'Home', to: '/' },
          { label: 'My account', to: '/account' },
          { label: 'Orders', to: '/account/orders' },
          { label: order.orderNumber },
        ]}
      />

      <Link
        to="/account/orders"
        className="inline-flex items-center gap-1.5 text-sm font-bold text-brand-700 hover:text-brand-900"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        All orders
      </Link>

      {justPlaced ? (
        <Alert variant="success" title="Order placed successfully">
          {location.state?.paymentDue
            ? 'Complete your online payment below so the seller can process your order.'
            : 'The seller has been notified. You can follow the progress on this page.'}
        </Alert>
      ) : null}

      <PaymentReturnBanner
        paymentParam={paymentParam}
        order={order}
        onRefresh={() => fetchOrder({ silent: true })}
        refreshing={refreshing}
      />

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-700">Order details</p>
            <h1 className="mt-1 break-words text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
              {order.orderNumber}
            </h1>
            <p className="mt-1.5 text-sm text-slate-600">
              Placed {formatDateTime(order.createdAt)}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <OrderStatusBadge status={order.status} />
              <PaymentStatusBadge status={order.paymentStatus} />
              <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                {order.paymentMethod === 'COD' ? (
                  <Wallet className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <CreditCard className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {PAYMENT_METHOD_LABELS[order.paymentMethod] || order.paymentMethod}
              </span>
              <button
                type="button"
                onClick={() => fetchOrder({ silent: true })}
                disabled={refreshing}
                className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:opacity-60"
                aria-label="Refresh order status"
              >
                <RefreshCw className={cx('h-3.5 w-3.5', refreshing ? 'animate-spin' : '')} aria-hidden="true" />
                {refreshing ? 'Refreshing…' : 'Refresh'}
              </button>
            </div>
          </div>

          {showCancel || showConfirm || showReturn || showDispute ? (
            <div className="flex flex-wrap gap-2">
              {showConfirm ? (
                <Button onClick={() => openDialog('confirm-delivery')}>
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  Confirm delivery
                </Button>
              ) : null}
              {showReturn ? (
                <Button variant="secondary" onClick={() => openDialog('return')}>
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  Request return
                </Button>
              ) : null}
              {showDispute ? (
                <Button variant="secondary" onClick={() => openDialog('dispute')}>
                  <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                  Open dispute
                </Button>
              ) : null}
              {showCancel ? (
                <Button variant="outlineDanger" onClick={() => openDialog('cancel')}>
                  <XCircle className="h-4 w-4" aria-hidden="true" />
                  Cancel order
                </Button>
              ) : null}
            </div>
          ) : null}
        </div>
      </section>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,0.6fr)]">
        <div className="space-y-6">
          <section
            aria-labelledby="order-tracking-heading"
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-6"
          >
            <h2
              id="order-tracking-heading"
              className="flex items-center gap-2 text-lg font-extrabold tracking-tight text-slate-900"
            >
              <Truck className="h-5 w-5 text-brand-700" aria-hidden="true" />
              Track your order
            </h2>
            <div className="mt-4">
              <ProgressTracker order={order} />
            </div>
          </section>

          <section
            aria-labelledby="order-items-heading"
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2
                id="order-items-heading"
                className="flex items-center gap-2 text-lg font-extrabold tracking-tight text-slate-900"
              >
                <Package className="h-5 w-5 text-brand-700" aria-hidden="true" />
                Items in this order
              </h2>
              <span className="text-xs font-medium text-slate-500">
                {items.length} line item{items.length === 1 ? '' : 's'}
              </span>
            </div>

            <ul className="mt-4 divide-y divide-slate-100">
              {items.map((item) => {
                const image = item.imageSnapshot || item.product?.image || null;
                const canOpenProduct =
                  item.product && !item.product.deleted && item.product.status === 'APPROVED';
                const productPath = `/products/${item.productId}`;
                const reviewable = canReviewOrderItem(order, item);
                const review = item.review;

                return (
                  <li key={item.id} className="py-4 first:pt-0 last:pb-0">
                    <div className="flex flex-col gap-3 sm:flex-row">
                      <div className="flex min-w-0 flex-1 gap-3">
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
                          <h3 className="break-words text-sm font-bold text-slate-900">
                            {canOpenProduct ? (
                              <Link to={productPath} className="hover:text-brand-700">
                                {item.titleSnapshot}
                              </Link>
                            ) : (
                              item.titleSnapshot
                            )}
                          </h3>
                          <p className="mt-1 text-xs text-slate-500">
                            {getConditionLabel(item.conditionSnapshot)} · Qty {item.quantity} ·{' '}
                            {formatPrice(item.priceSnapshot)} each
                          </p>
                          {review ? (
                            <div className="mt-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                              <div className="flex flex-wrap items-center gap-2">
                                <ReviewStatusBadge status={review.status} />
                                <RatingStars rating={review.rating} />
                                <span className="text-[11px] text-slate-500">
                                  {formatDateTime(review.createdAt)}
                                </span>
                              </div>
                              {review.comment ? (
                                <p className="mt-2 whitespace-pre-line break-words text-xs leading-relaxed text-slate-700">
                                  {review.comment}
                                </p>
                              ) : null}
                              <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
                                {review.status === 'PENDING'
                                  ? 'Your review is waiting for moderation. It will appear on the product page once approved.'
                                  : review.status === 'REJECTED'
                                    ? 'Your review was not published. You can contact support if you have questions.'
                                    : 'Your review is published on the product page.'}
                                {review.status === 'APPROVED' && canOpenProduct ? (
                                  <>
                                    {' '}
                                    <Link
                                      to={`${productPath}#reviews`}
                                      className="font-bold text-brand-700 hover:text-brand-900"
                                    >
                                      View on product page
                                    </Link>
                                  </>
                                ) : null}
                              </p>
                            </div>
                          ) : null}
                        </div>
                      </div>

                      <div className="flex shrink-0 flex-row items-center justify-between gap-3 sm:flex-col sm:items-end">
                        <p className="text-sm font-extrabold text-slate-900">
                          {formatPrice(item.subtotal)}
                        </p>
                        {reviewable ? (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => setReviewItem(item)}
                            aria-label={`Write a review for ${item.titleSnapshot}`}
                          >
                            <Star className="h-3.5 w-3.5" aria-hidden="true" />
                            Write a review
                          </Button>
                        ) : null}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>

            <dl className="mt-5 space-y-2 border-t border-slate-200 pt-4 text-sm">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-slate-600">Subtotal</dt>
                <dd className="font-semibold text-slate-900">{formatPrice(order.subtotal)}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-slate-600">Delivery fee</dt>
                <dd className="font-semibold text-slate-900">
                  {Number(order.deliveryFee) === 0 ? 'Free' : formatPrice(order.deliveryFee)}
                </dd>
              </div>
              {Number(order.discount) > 0 ? (
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-slate-600">Discount</dt>
                  <dd className="font-semibold text-emerald-700">
                    − {formatPrice(order.discount)}
                  </dd>
                </div>
              ) : null}
              <div className="flex items-center justify-between gap-3 border-t border-slate-200 pt-2 text-base">
                <dt className="font-extrabold text-slate-900">Order total</dt>
                <dd className="font-extrabold text-brand-800">{formatPrice(order.total)}</dd>
              </div>
            </dl>

            {order.notes ? (
              <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-xs leading-relaxed text-slate-600">
                <span className="font-bold text-slate-800">Your notes:</span> {order.notes}
              </div>
            ) : null}
          </section>

          {refunds.length > 0 ? (
            <section
              aria-labelledby="order-refunds-heading"
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-6"
            >
              <h2
                id="order-refunds-heading"
                className="flex items-center gap-2 text-lg font-extrabold tracking-tight text-slate-900"
              >
                <RotateCcw className="h-5 w-5 text-brand-700" aria-hidden="true" />
                Refund status
              </h2>
              <ul className="mt-4 space-y-3">
                {refunds.map((refund) => (
                  <li key={refund.id} className="rounded-xl border border-slate-200 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-extrabold text-slate-900">
                        {formatPrice(refund.amount)}
                      </p>
                      <RefundStatusBadge status={refund.status} />
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                      {REFUND_EXPLANATIONS[refund.status] || REFUND_STATUS_LABELS[refund.status] || ''}
                    </p>
                    <dl className="mt-2.5 grid gap-1 text-[11px] text-slate-500 sm:grid-cols-2">
                      <div>
                        <dt className="inline font-semibold text-slate-600">Reason: </dt>
                        <dd className="inline">{refund.reason || '—'}</dd>
                      </div>
                      <div>
                        <dt className="inline font-semibold text-slate-600">Requested: </dt>
                        <dd className="inline">{formatDateTime(refund.createdAt)}</dd>
                      </div>
                      {refund.processedAt ? (
                        <div>
                          <dt className="inline font-semibold text-slate-600">Processed: </dt>
                          <dd className="inline">{formatDateTime(refund.processedAt)}</dd>
                        </div>
                      ) : null}
                      {refund.providerReference ? (
                        <div>
                          <dt className="inline font-semibold text-slate-600">Reference: </dt>
                          <dd className="inline break-all">{refund.providerReference}</dd>
                        </div>
                      ) : null}
                    </dl>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>

        <div className="space-y-6">
          <section
            id="payment"
            aria-labelledby="order-payment-heading"
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card"
          >
            <h2
              id="order-payment-heading"
              className="flex items-center gap-2 text-base font-extrabold tracking-tight text-slate-900"
            >
              <CreditCard className="h-4 w-4 text-brand-700" aria-hidden="true" />
              Payment
            </h2>

            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-slate-500">Method</dt>
                <dd className="font-semibold text-slate-900">
                  {PAYMENT_METHOD_LABELS[order.paymentMethod] || order.paymentMethod}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-slate-500">Status</dt>
                <dd>
                  <PaymentStatusBadge status={order.paymentStatus} />
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-slate-500">Amount</dt>
                <dd className="font-extrabold text-slate-900">{formatPrice(order.total)}</dd>
              </div>
            </dl>

            {order.paymentMethod === 'ONLINE' && order.paymentStatus === 'PAID' ? (
              <Alert variant="success" className="mt-4">
                Payment confirmed by the server
                {paymentSummary?.paid?.paidAt
                  ? ` on ${formatDateTime(paymentSummary.paid.paidAt)}`
                  : ''}
                .
              </Alert>
            ) : null}

            {order.paymentMethod === 'ONLINE' && order.paymentStatus === 'FAILED' ? (
              <Alert variant="error" className="mt-4" title="Last payment attempt failed">
                {paymentSummary?.failed?.failureReason ||
                  'The payment provider reported that the payment failed.'}
                {payable ? ' You can try again below.' : ''}
              </Alert>
            ) : null}

            {payError ? (
              <Alert variant="error" className="mt-4">
                {payError}
              </Alert>
            ) : null}

            {payable ? (
              <div className="mt-4">
                <Button
                  className="w-full"
                  onClick={handlePayNow}
                  loading={payBusy}
                  loadingText="Opening secure checkout…"
                >
                  <CreditCard className="h-4 w-4" aria-hidden="true" />
                  {order.paymentStatus === 'FAILED' || paymentSummary?.failed
                    ? 'Retry payment'
                    : 'Pay now'}
                </Button>
                <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
                  You will be redirected to the sandbox payment gateway. The order is marked paid
                  only after the server verifies the provider webhook.
                  {order.paymentStatus === 'PENDING' && paymentSummary?.pendingOnline
                    ? ' A payment session is already waiting for completion.'
                    : ''}
                </p>
              </div>
            ) : null}

            {order.paymentMethod === 'ONLINE' &&
            order.paymentStatus !== 'PAID' &&
            !payable &&
            order.status === 'PENDING' ? (
              <p className="mt-3 text-xs text-slate-500">
                Online payment is not available in this order&apos;s current state.
              </p>
            ) : null}

            {payments.length > 0 ? (
              <div className="mt-5">
                <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  Payment attempts
                </h3>
                <ul className="mt-2 space-y-2">
                  {payments.map((payment) => (
                    <li
                      key={payment.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2.5 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-slate-800">
                          {PAYMENT_METHOD_LABELS[payment.method] || payment.method} ·{' '}
                          {formatPrice(payment.amount)}
                        </span>
                        <PaymentStatusBadge status={payment.status} />
                      </div>
                      <p className="mt-1 text-[11px] text-slate-500">
                        Started {formatDateTime(payment.createdAt)}
                        {payment.paidAt ? ` · Paid ${formatDateTime(payment.paidAt)}` : ''}
                      </p>
                      {payment.providerReference ? (
                        <p className="mt-0.5 break-all text-[11px] text-slate-500">
                          Reference: {payment.providerReference}
                        </p>
                      ) : null}
                      {payment.failureReason ? (
                        <p className="mt-0.5 text-[11px] font-medium text-red-600">
                          {payment.failureReason}
                        </p>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </section>

          <section
            aria-labelledby="order-seller-heading"
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card"
          >
            <h2
              id="order-seller-heading"
              className="flex items-center gap-2 text-base font-extrabold tracking-tight text-slate-900"
            >
              <Store className="h-4 w-4 text-brand-700" aria-hidden="true" />
              Salesperson
            </h2>
            <div className="mt-3 flex items-center gap-3">
              <Avatar name={sellerName} src={order.seller?.avatarUrl} size="md" />
              <div className="min-w-0">
                <Link
                  to={sellerPath}
                  className="block truncate text-sm font-bold text-slate-900 hover:text-brand-700"
                >
                  {sellerName}
                </Link>
                {order.seller?.fullName && sellerProfile?.businessName ? (
                  <p className="truncate text-xs text-slate-500">{order.seller.fullName}</p>
                ) : null}
                {sellerProfile?.city ? (
                  <p className="mt-0.5 inline-flex items-center gap-1 text-xs text-slate-500">
                    <MapPin className="h-3 w-3" aria-hidden="true" />
                    {sellerProfile.city}
                  </p>
                ) : null}
              </div>
            </div>
            <div className="mt-4 grid gap-2">
              <Link
                to={sellerPath}
                className={buttonClasses({ variant: 'secondary', size: 'md', className: 'w-full' })}
              >
                Visit storefront
              </Link>
              {order.sellerId ? (
                <ContactSellerButton
                  sellerId={order.sellerId}
                  sellerName={sellerName}
                  className="w-full"
                />
              ) : null}
            </div>
          </section>

          <section
            aria-labelledby="order-delivery-heading"
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card"
          >
            <h2
              id="order-delivery-heading"
              className="flex items-center gap-2 text-base font-extrabold tracking-tight text-slate-900"
            >
              <MapPin className="h-4 w-4 text-brand-700" aria-hidden="true" />
              Delivery address
            </h2>
            <address className="mt-3 space-y-1 text-sm not-italic leading-relaxed text-slate-600">
              {addressLines.map((line) => (
                <span key={line} className="block">
                  {line}
                </span>
              ))}
            </address>
          </section>

          <section
            aria-labelledby="order-info-heading"
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card"
          >
            <h2
              id="order-info-heading"
              className="flex items-center gap-2 text-base font-extrabold tracking-tight text-slate-900"
            >
              <FileText className="h-4 w-4 text-brand-700" aria-hidden="true" />
              Order information
            </h2>
            <dl className="mt-3 space-y-2 text-xs">
              <div className="flex items-start justify-between gap-3">
                <dt className="text-slate-500">Order number</dt>
                <dd className="break-all text-right font-semibold text-slate-800">
                  {order.orderNumber}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-3">
                <dt className="text-slate-500">Placed</dt>
                <dd className="text-right font-medium text-slate-700">
                  {formatDateTime(order.createdAt)}
                </dd>
              </div>
              {order.deliveredAt ? (
                <div className="flex items-start justify-between gap-3">
                  <dt className="text-slate-500">Delivered</dt>
                  <dd className="text-right font-medium text-slate-700">
                    {formatDateTime(order.deliveredAt)}
                  </dd>
                </div>
              ) : null}
              {order.cancelledAt ? (
                <div className="flex items-start justify-between gap-3">
                  <dt className="text-slate-500">Cancelled</dt>
                  <dd className="text-right font-medium text-slate-700">
                    {formatDateTime(order.cancelledAt)}
                  </dd>
                </div>
              ) : null}
              {order.cancelReason ? (
                <div>
                  <dt className="text-slate-500">Cancellation reason</dt>
                  <dd className="mt-0.5 leading-relaxed text-slate-700">{order.cancelReason}</dd>
                </div>
              ) : null}
              {order.returnRequestedAt ? (
                <div>
                  <dt className="text-slate-500">Return requested</dt>
                  <dd className="mt-0.5 leading-relaxed text-slate-700">
                    {formatDateTime(order.returnRequestedAt)}
                    {order.returnReason ? ` — ${order.returnReason}` : ''}
                  </dd>
                </div>
              ) : null}
              {order.paymentStatus === 'PAID' && order.paymentMethod === 'COD' ? (
                <p className="flex items-center gap-1.5 rounded-lg bg-emerald-50 px-2.5 py-2 text-[11px] font-medium text-emerald-800">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  Cash on Delivery payment collected on delivery.
                </p>
              ) : null}
            </dl>
          </section>
        </div>
      </div>

      {dialogConfig ? (
        <ActionModal
          open={Boolean(dialog)}
          title={dialogConfig.title}
          description={dialogConfig.description}
          confirmLabel={dialogConfig.confirmLabel}
          confirmVariant={dialogConfig.confirmVariant}
          showReason={dialogConfig.showReason}
          reasonLabel={dialogConfig.reasonLabel}
          reasonOptional={dialogConfig.reasonOptional}
          requireReason={dialogConfig.requireReason}
          minLength={dialogConfig.minLength}
          maxLength={dialogConfig.maxLength}
          placeholder={dialogConfig.placeholder}
          error={actionError}
          busy={actionBusy}
          onClose={() => {
            if (!actionBusy) {
              setDialog(null);
              setActionError(null);
            }
          }}
          onConfirm={(reason) => runAction(dialog, reason)}
        />
      ) : null}

      <ReviewModal
        open={Boolean(reviewItem)}
        item={reviewItem}
        orderNumber={order.orderNumber}
        onClose={() => setReviewItem(null)}
        onSubmitted={handleReviewSubmitted}
        onConflict={handleReviewConflict}
      />
    </div>
  );
}
