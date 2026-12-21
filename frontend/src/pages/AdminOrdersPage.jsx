import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, Receipt, RefreshCw, Search, X } from 'lucide-react';
import Button from '../components/ui/Button';
import EmptyState from '../components/ui/EmptyState';
import Pagination from '../components/ui/Pagination';
import { PaymentStatusBadge, OrderStatusBadge } from '../components/customer/StatusBadges';
import { AdminErrorState, AdminListSkeleton, AdminPageHeader } from '../components/admin/AdminUI';
import { getApiError } from '../lib/errors';
import { formatDateTime } from '../lib/format';
import { formatPrice } from '../lib/marketplace';
import {
  ORDER_STATUSES,
  ORDER_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  getOrderItemCount,
  getOrderSellerName,
} from '../lib/orders';
import { adminService } from '../services/adminService';

const PAGE_LIMIT = 10;
const PAYMENT_STATUSES = ['PENDING', 'PAID', 'FAILED', 'REFUNDED', 'PARTIALLY_REFUNDED'];

export default function AdminOrdersPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const statusFilter = searchParams.get('status') || '';
  const paymentStatusFilter = searchParams.get('paymentStatus') || '';
  const searchQuery = searchParams.get('search') || '';
  const page = Math.max(1, Number(searchParams.get('page')) || 1);

  const [searchInput, setSearchInput] = useState(searchQuery);
  const [orders, setOrders] = useState([]);
  const [meta, setMeta] = useState(null);
  const [status, setStatus] = useState('loading');
  const [loadError, setLoadError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    setSearchInput(searchQuery);
  }, [searchQuery]);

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
        const result = await adminService.getOrders({
          status: statusFilter,
          paymentStatus: paymentStatusFilter,
          search: searchQuery,
          page,
          limit: PAGE_LIMIT,
        });
        setOrders(result.items);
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
    [statusFilter, paymentStatusFilter, searchQuery, page],
  );

  useEffect(() => {
    load();
  }, [load]);

  const hasFilters = Boolean(statusFilter || paymentStatusFilter || searchQuery);

  const handleSearchSubmit = (event) => {
    event.preventDefault();
    updateParams({ search: searchInput.trim(), page: 1 });
  };

  const clearFilters = () => {
    setSearchInput('');
    setSearchParams(new URLSearchParams(), { replace: true });
  };

  return (
    <div className="space-y-5">
      <AdminPageHeader
        eyebrow="Transactions"
        title="Orders"
        description="Inspect all customer orders, payments, refunds and status history. Open an order to override its status or start a refund request."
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
        aria-label="Order filters"
        className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card sm:p-5"
      >
        <form
          onSubmit={handleSearchSubmit}
          className="grid gap-3 md:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_190px_180px_auto] xl:items-end"
        >
          <div>
            <label htmlFor="admin-order-search" className="mb-1.5 block text-xs font-semibold text-slate-600">
              Search by order number
            </label>
            <input
              id="admin-order-search"
              type="search"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="e.g. ORD-2026..."
              maxLength={120}
              className="block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
            />
          </div>
          <div>
            <label htmlFor="admin-order-status" className="mb-1.5 block text-xs font-semibold text-slate-600">
              Order status
            </label>
            <select
              id="admin-order-status"
              value={statusFilter}
              onChange={(event) => updateParams({ status: event.target.value, page: 1 })}
              className="block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
            >
              <option value="">All statuses</option>
              {ORDER_STATUSES.map((value) => (
                <option key={value} value={value}>
                  {ORDER_STATUS_LABELS[value]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="admin-order-payment" className="mb-1.5 block text-xs font-semibold text-slate-600">
              Payment status
            </label>
            <select
              id="admin-order-payment"
              value={paymentStatusFilter}
              onChange={(event) => updateParams({ paymentStatus: event.target.value, page: 1 })}
              className="block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
            >
              <option value="">All payments</option>
              {PAYMENT_STATUSES.map((value) => (
                <option key={value} value={value}>
                  {PAYMENT_STATUS_LABELS[value] || value}
                </option>
              ))}
            </select>
          </div>
          <div className="flex gap-2 md:justify-end">
            <Button type="submit" variant="secondary">
              <Search className="h-4 w-4" aria-hidden="true" />
              Search
            </Button>
            {hasFilters ? (
              <Button type="button" variant="ghost" onClick={clearFilters}>
                <X className="h-4 w-4" aria-hidden="true" />
                Clear
              </Button>
            ) : null}
          </div>
        </form>
      </section>

      {status === 'loading' ? <AdminListSkeleton label="Loading orders…" /> : null}

      {status === 'error' ? (
        <AdminErrorState
          title="We couldn't load orders"
          error={loadError}
          onRetry={() => load()}
        />
      ) : null}

      {status === 'ready' && orders.length === 0 ? (
        <EmptyState
          icon={Receipt}
          title="No orders found"
          description={
            hasFilters
              ? 'Try a different search or clear the filters.'
              : 'Customer orders will appear here after checkout.'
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

      {status === 'ready' && orders.length > 0 ? (
        <>
          <ul className="space-y-3">
            {orders.map((order) => (
              <li
                key={order.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card sm:p-5"
              >
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        to={`/admin/orders/${order.id}`}
                        className="text-sm font-extrabold text-slate-900 hover:text-brand-700"
                      >
                        {order.orderNumber}
                      </Link>
                      <OrderStatusBadge status={order.status} />
                      <PaymentStatusBadge status={order.paymentStatus} />
                    </div>
                    <p className="mt-1 text-xs text-slate-600">
                      {formatDateTime(order.createdAt)} · {getOrderItemCount(order)} item
                      {getOrderItemCount(order) === 1 ? '' : 's'} ·{' '}
                      {PAYMENT_METHOD_LABELS[order.paymentMethod] || order.paymentMethod}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Buyer: {order.buyer?.fullName || '—'} · Seller: {getOrderSellerName(order)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center justify-between gap-4 sm:justify-end">
                    <p className="text-base font-extrabold text-slate-900">{formatPrice(order.total)}</p>
                    <Link
                      to={`/admin/orders/${order.id}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-brand-200 bg-brand-50 px-3 py-1.5 text-xs font-semibold text-brand-800 transition-colors hover:bg-brand-100"
                    >
                      View order
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              </li>
            ))}
          </ul>
          <Pagination
            meta={meta}
            onPageChange={(nextPage) => updateParams({ page: nextPage })}
            itemLabel="orders"
            ariaLabel="Admin order pagination"
          />
        </>
      ) : null}
    </div>
  );
}
