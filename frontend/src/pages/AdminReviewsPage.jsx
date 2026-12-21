import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { RefreshCw, Star } from 'lucide-react';
import Button from '../components/ui/Button';
import EmptyState from '../components/ui/EmptyState';
import Modal from '../components/ui/Modal';
import Pagination from '../components/ui/Pagination';
import RatingStars from '../components/ui/RatingStars';
import { useToast } from '../components/ui/ToastProvider';
import { ReviewStatusBadge } from '../components/customer/StatusBadges';
import { AdminErrorState, AdminListSkeleton, AdminPageHeader } from '../components/admin/AdminUI';
import { getApiError } from '../lib/errors';
import { formatDateTime } from '../lib/format';
import { REVIEW_STATUSES } from '../lib/admin';
import { rejectReviewSchema } from '../lib/schemas/adminSchemas';
import { adminService } from '../services/adminService';

const PAGE_LIMIT = 10;
const REVIEW_STATUS_LABELS = {
  PENDING: 'Awaiting moderation',
  APPROVED: 'Published',
  REJECTED: 'Not published',
};

function getReviewActions(status) {
  if (status === 'PENDING') {
    return [
      { status: 'APPROVED', label: 'Approve review', variant: 'primary' },
      { status: 'REJECTED', label: 'Reject review', variant: 'outlineDanger' },
    ];
  }
  if (status === 'APPROVED') {
    return [{ status: 'REJECTED', label: 'Reject review', variant: 'outlineDanger' }];
  }
  if (status === 'REJECTED') {
    return [{ status: 'APPROVED', label: 'Approve review', variant: 'primary' }];
  }
  return [];
}

export default function AdminReviewsPage() {
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const statusFilter = searchParams.get('status') || '';
  const page = Math.max(1, Number(searchParams.get('page')) || 1);

  const [reviews, setReviews] = useState([]);
  const [meta, setMeta] = useState(null);
  const [status, setStatus] = useState('loading');
  const [loadError, setLoadError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [selected, setSelected] = useState(null);
  const [reason, setReason] = useState('');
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
        const result = await adminService.getReviews({
          status: statusFilter,
          page,
          limit: PAGE_LIMIT,
        });
        setReviews(result.items);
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
    [statusFilter, page],
  );

  useEffect(() => {
    load();
  }, [load]);

  const openAction = (review, action) => {
    setSelected({ review, action });
    setReason('');
    setActionError(null);
  };

  const closeAction = () => {
    if (!busy) setSelected(null);
  };

  const handleAction = async (event) => {
    event.preventDefault();
    if (!selected || busy) return;
    const { review, action } = selected;
    let trimmed = reason.trim();
    if (action.status === 'REJECTED') {
      const parsed = rejectReviewSchema.safeParse({ reason });
      if (!parsed.success) {
        setActionError(parsed.error.issues[0]?.message || 'Add a rejection reason.');
        return;
      }
      trimmed = parsed.data.reason;
    }
    setBusy(true);
    setActionError(null);
    try {
      await adminService.moderateReview(review.id, {
        status: action.status,
        ...(action.status === 'REJECTED' && trimmed ? { reason: trimmed } : {}),
      });
      setSelected(null);
      toast.success(action.status === 'APPROVED' ? 'Review approved and published.' : 'Review rejected.');
      await load({ silent: true });
    } catch (error) {
      const apiError = getApiError(error);
      setActionError(apiError.message || 'This review could not be moderated.');
      if ([404, 409, 422].includes(apiError.status)) load({ silent: true });
    } finally {
      setBusy(false);
    }
  };

  const clearFilter = () => setSearchParams(new URLSearchParams(), { replace: true });

  return (
    <div className="space-y-5">
      <AdminPageHeader
        eyebrow="Community"
        title="Reviews"
        description="Moderate product reviews before they appear on listings. Approving or rejecting recalculates the product rating."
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
        aria-label="Review filters"
        className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card sm:p-5"
      >
        <div className="w-full sm:max-w-xs">
          <label htmlFor="admin-review-status" className="mb-1.5 block text-xs font-semibold text-slate-600">
            Moderation status
          </label>
          <select
            id="admin-review-status"
            value={statusFilter}
            onChange={(event) => updateParams({ status: event.target.value, page: 1 })}
            className="block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
          >
            <option value="">All reviews</option>
            {REVIEW_STATUSES.map((value) => (
              <option key={value} value={value}>
                {REVIEW_STATUS_LABELS[value]}
              </option>
            ))}
          </select>
        </div>
      </section>

      {status === 'loading' ? <AdminListSkeleton label="Loading reviews…" /> : null}

      {status === 'error' ? (
        <AdminErrorState
          title="We couldn't load reviews"
          error={loadError}
          onRetry={() => load()}
        />
      ) : null}

      {status === 'ready' && reviews.length === 0 ? (
        <EmptyState
          icon={Star}
          title="No reviews found"
          description={
            statusFilter
              ? 'No reviews match this moderation status.'
              : 'Customer reviews will appear here after delivered purchases.'
          }
          action={
            statusFilter ? (
              <Button variant="secondary" onClick={clearFilter}>
                Clear filter
              </Button>
            ) : null
          }
        />
      ) : null}

      {status === 'ready' && reviews.length > 0 ? (
        <>
          <ul className="space-y-3">
            {reviews.map((review) => {
              const actions = getReviewActions(review.status);
              return (
                <li
                  key={review.id}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card sm:p-5"
                >
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <RatingStars rating={review.rating} />
                        <ReviewStatusBadge status={review.status} />
                      </div>
                      <p className="mt-1.5 text-sm font-bold text-slate-900">
                        <Link
                          to={`/admin/products/${review.productId}`}
                          className="hover:text-brand-700"
                        >
                          {review.product?.title || `Product ${review.productId}`}
                        </Link>
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        By {review.customer?.fullName || 'Customer'} · {formatDateTime(review.createdAt)}
                        {review.moderatedAt ? ` · Moderated ${formatDateTime(review.moderatedAt)}` : ''}
                      </p>
                      <p className="mt-2 text-sm leading-relaxed text-slate-700">
                        {review.comment || 'No written comment.'}
                      </p>
                      {review.moderationReason ? (
                        <p className="mt-1.5 text-xs text-red-700">
                          <span className="font-semibold">Reason:</span> {review.moderationReason}
                        </p>
                      ) : null}
                    </div>
                    <div className="flex shrink-0 flex-wrap gap-2">
                      {actions.length === 0 ? (
                        <span className="text-xs font-medium text-slate-500">
                          No actions available.
                        </span>
                      ) : (
                        actions.map((action) => (
                          <Button
                            key={action.status}
                            size="sm"
                            variant={action.variant === 'outlineDanger' ? 'outlineDanger' : action.variant}
                            onClick={() => openAction(review, action)}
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
            itemLabel="reviews"
            ariaLabel="Review pagination"
          />
        </>
      ) : null}

      <Modal
        open={Boolean(selected)}
        title={selected ? `${selected.action.label}?` : 'Moderate review'}
        description={
          selected?.action.status === 'APPROVED'
            ? 'The review becomes public and the product rating is recalculated.'
            : 'The review stays hidden and the reason is shown to the customer. The product rating is recalculated.'
        }
        onClose={closeAction}
      >
        <form onSubmit={handleAction} noValidate>
          {actionError ? (
            <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
              {actionError}
            </p>
          ) : null}
          {selected?.action.status === 'REJECTED' ? (
            <>
              <label htmlFor="admin-review-reason" className="block text-sm font-semibold text-slate-800">
                Rejection reason <span className="text-red-500">*</span>
              </label>
              <textarea
                id="admin-review-reason"
                rows={3}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                maxLength={1000}
                disabled={busy}
                placeholder="Explain why this review is not published."
                className="mt-1.5 block w-full resize-y rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 disabled:bg-slate-50"
              />
            </>
          ) : (
            <p className="text-sm leading-relaxed text-slate-600">
              Confirm that this review should be published on the product page.
            </p>
          )}
          <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={closeAction} disabled={busy}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant={selected?.action.status === 'REJECTED' ? 'danger' : 'primary'}
              loading={busy}
              loadingText="Saving…"
            >
              {selected?.action.label || 'Confirm'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
