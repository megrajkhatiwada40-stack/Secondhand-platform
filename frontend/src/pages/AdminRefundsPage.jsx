import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, RefreshCw, RotateCcw, X } from 'lucide-react';
import Button from '../components/ui/Button';
import EmptyState from '../components/ui/EmptyState';
import Modal from '../components/ui/Modal';
import Pagination from '../components/ui/Pagination';
import { useToast } from '../components/ui/ToastProvider';
import { OrderStatusBadge, RefundStatusBadge } from '../components/customer/StatusBadges';
import { AdminErrorState, AdminListSkeleton, AdminPageHeader } from '../components/admin/AdminUI';
import { getApiError } from '../lib/errors';
import { formatDateTime } from '../lib/format';
import { formatPrice } from '../lib/marketplace';
import { REFUND_STATUS_LABELS, getRefundActions } from '../lib/admin';
import { adminService } from '../services/adminService';

const PAGE_LIMIT = 10;
const REFUND_STATUSES = ['PENDING', 'APPROVED', 'PROCESSING', 'REJECTED', 'PROCESSED'];

export default function AdminRefundsPage() {
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const statusFilter = searchParams.get('status') || '';
  const orderIdFilter = searchParams.get('orderId') || '';
  const page = Math.max(1, Number(searchParams.get('page')) || 1);

  const [refunds, setRefunds] = useState([]);
  const [meta, setMeta] = useState(null);
  const [status, setStatus] = useState('loading');
  const [loadError, setLoadError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [selected, setSelected] = useState(null);
  const [note, setNote] = useState('');
  const [actionError, setActionError] = useState(null);
  const [busy, setBusy] = useState(false);

  const updateParams = useCallback(
    (patch) => {
      setSearchParams(
        (previous) => {
          const next = new URLSearchParams(previous);
          Object.entries(patch).forEach(([key, value]) => {
            if (value === '' || value == null || (key === 'page' && Number(value) <= 1)) {
              next.delete(key);
            } else {
              next.set(key, String(value));
            }
          });
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  const load = useCallback(
    async ({ silent = false } = {}) => {
      if (silent) setRefreshing(true);
      else {
        setStatus('loading');
        setLoadError(null);
      }
      try {
        const result = await adminService.getRefunds({
          status: statusFilter,
          orderId: orderIdFilter,
          page,
          limit: PAGE_LIMIT,
        });
        setRefunds(result.items);
        setMeta(result.meta);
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
    [statusFilter, orderIdFilter, page],
  );

  useEffect(() => {
    load();
  }, [load]);

  const openAction = (refund, action) => {
    setSelected({ refund, action });
    setNote('');
    setActionError(null);
  };

  const closeAction = () => {
    if (!busy) setSelected(null);
  };

  const handleAction = async (event) => {
    event.preventDefault();
    if (!selected || busy) return;
    const { refund, action } = selected;
    const trimmed = note.trim();
    if (action.status === 'REJECTED' && trimmed.length < 3) {
      setActionError('Add a short note explaining why this refund is rejected (at least 3 characters).');
      return;
    }
    setBusy(true);
    setActionError(null);
    try {
      await adminService.updateRefund(refund.id, {
        status: action.status,
        ...(trimmed ? { note: trimmed } : {}),
      });
      setSelected(null);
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
      setActionError(apiError.message || 'This refund action could not be completed.');
      if ([404, 409, 422].includes(apiError.status)) load({ silent: true });
    } finally {
      setBusy(false);
    }
  };

  const hasFilters = Boolean(statusFilter || orderIdFilter);
  const clearFilters = () => setSearchParams(new URLSearchParams(), { replace: true });
  const orderNumber = refunds.find((refund) => refund.order?.orderNumber)?.order?.orderNumber;

  return (
    <div className="space-y-5">
      <AdminPageHeader
        eyebrow="Finance"
        title="Refunds"
        description="Review refund requests, approve or reject them, and process approved refunds through the original payment provider."
        actions={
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
        }
      />

      <section
        aria-label="Refund filters"
        className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card sm:p-5"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="w-full sm:max-w-xs">
            <label htmlFor="admin-refund-status" className="mb-1.5 block text-xs font-semibold text-slate-600">
              Refund status
            </label>
            <select
              id="admin-refund-status"
              value={statusFilter}
              onChange={(event) => updateParams({ status: event.target.value, page: 1 })}
              className="block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
            >
              <option value="">All refunds</option>
              {REFUND_STATUSES.map((value) => (
                <option key={value} value={value}>
                  {REFUND_STATUS_LABELS[value]}
                </option>
              ))}
            </select>
          </div>
          {orderIdFilter ? (
            <div className="flex flex-wrap items-center gap-2 sm:pb-1">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-brand-200 bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-800">
                {orderNumber ? `Order ${orderNumber}` : `Order ID ${orderIdFilter}`}
              </span>
              <Link
                to={`/admin/orders/${orderIdFilter}`}
                className="inline-flex items-center gap-1 text-xs font-bold text-brand-700 hover:text-brand-900"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Back to order
              </Link>
              <button
                type="button"
                onClick={() => updateParams({ orderId: '', page: 1 })}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                Clear order filter
              </button>
            </div>
          ) : null}
        </div>
        {orderIdFilter && status === 'ready' && refunds.length === 0 ? (
          <p className="mt-3 text-xs text-slate-500">
            No refunds match this order filter. Clear it to see all refunds.
          </p>
        ) : null}
      </section>

      {status === 'loading' ? <AdminListSkeleton label="Loading refunds…" /> : null}

      {status === 'error' ? (
        <AdminErrorState
          title="We couldn't load refunds"
          error={loadError}
          onRetry={() => load()}
        />
      ) : null}

      {status === 'ready' && refunds.length === 0 ? (
        <EmptyState
          icon={RotateCcw}
          title="No refunds found"
          description={
            hasFilters
              ? 'Try a different status or clear the filters.'
              : 'Refund requests created from orders will appear here.'
          }
          action={
            hasFilters ? (
              <Button variant="secondary" onClick={clearFilters}>
                Clear filters
              </Button>
            ) : null
          }
        />
      ) : null}

      {status === 'ready' && refunds.length > 0 ? (
        <>
          <ul className="space-y-3">
            {refunds.map((refund) => {
              const actions = getRefundActions(refund);
              return (
                <li
                  key={refund.id}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card sm:p-5"
                >
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-base font-extrabold text-slate-900">
                          {formatPrice(refund.amount)}
                        </p>
                        <RefundStatusBadge status={refund.status} />
                      </div>
                      <p className="mt-1 text-xs text-slate-600">
                        {refund.order ? (
                          <Link
                            to={`/admin/orders/${refund.order.id}`}
                            className="font-bold text-brand-700 hover:underline"
                          >
                            {refund.order.orderNumber}
                          </Link>
                        ) : (
                          `Order ${refund.orderId}`
                        )}{' '}
                        · {refund.payment?.method || 'Payment'} via {refund.payment?.provider || '—'} (
                        {refund.payment?.status || '—'})
                      </p>
                      {refund.order ? (
                        <div className="mt-1.5">
                          <OrderStatusBadge status={refund.order.status} />
                        </div>
                      ) : null}
                      <p className="mt-2 text-sm leading-relaxed text-slate-700">{refund.reason}</p>
                      <p className="mt-1.5 text-xs text-slate-500">
                        Requested {formatDateTime(refund.createdAt)}
                        {refund.processedAt ? ` · Processed ${formatDateTime(refund.processedAt)}` : ''}
                      </p>
                      <p className="mt-0.5 break-all text-[11px] text-slate-400">
                        Refund {refund.id}
                        {refund.providerReference ? ` · Provider ref ${refund.providerReference}` : ''}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-wrap gap-2">
                      {actions.length === 0 ? (
                        <span className="text-xs font-medium text-slate-500">
                          No actions available for this status.
                        </span>
                      ) : (
                        actions.map((action) => (
                          <Button
                            key={action.status}
                            size="sm"
                            variant={action.variant === 'outlineDanger' ? 'outlineDanger' : action.variant}
                            onClick={() => openAction(refund, action)}
                          >
                            {action.label}
                          </Button>
                        ))
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
          <Pagination
            meta={meta}
            onPageChange={(nextPage) => updateParams({ page: nextPage })}
            itemLabel="refunds"
            ariaLabel="Refund pagination"
          />
        </>
      ) : null}

      <Modal
        open={Boolean(selected)}
        title={selected ? `${selected.action.label}?` : 'Update refund'}
        description={
          selected?.action.status === 'APPROVED'
            ? 'The refund becomes APPROVED and waits for processing. The customer is notified.'
            : selected?.action.status === 'REJECTED'
              ? 'The refund is closed as rejected and the customer is notified with your note.'
              : 'Processing sends the refund through the original payment provider. On success, the payment and order status are updated. A retry only succeeds if any previous processing claim has expired.'
        }
        onClose={closeAction}
      >
        <form onSubmit={handleAction} noValidate>
          {actionError ? (
            <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
              {actionError}
            </p>
          ) : null}
          {selected ? (
            <div className="mb-4 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
              <p className="font-bold text-slate-800">
                {formatPrice(selected.refund.amount)} · {selected.refund.order?.orderNumber || selected.refund.orderId}
              </p>
              <p className="mt-0.5">{selected.refund.reason}</p>
            </div>
          ) : null}
          <label htmlFor="admin-refund-note" className="block text-sm font-semibold text-slate-800">
            Note{' '}
            {selected?.action.status === 'REJECTED' ? (
              <span className="text-red-500">*</span>
            ) : (
              <span className="text-xs font-normal text-slate-400">Optional</span>
            )}
          </label>
          <textarea
            id="admin-refund-note"
            rows={3}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            maxLength={500}
            disabled={busy}
            placeholder={
              selected?.action.status === 'REJECTED'
                ? 'Explain why this refund is being rejected.'
                : 'Optional note for the audit log and customer.'
            }
            className="mt-1.5 block w-full resize-y rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 disabled:bg-slate-50"
          />
          <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={closeAction} disabled={busy}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant={selected?.action.status === 'REJECTED' ? 'danger' : 'primary'}
              loading={busy}
              loadingText="Updating…"
            >
              {selected?.action.label || 'Confirm'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
