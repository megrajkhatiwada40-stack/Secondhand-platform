import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import {
  CheckCircle2,
  Filter,
  Package,
  RefreshCw,
  Search,
  ShoppingBag,
  X,
} from 'lucide-react';
import Alert from '../components/ui/Alert';
import Button from '../components/ui/Button';
import EmptyState from '../components/ui/EmptyState';
import { Skeleton } from '../components/ui/Loading';
import Pagination from '../components/ui/Pagination';
import OrderCard from '../components/customer/OrderCard';
import { getApiError } from '../lib/errors';
import { formatPrice } from '../lib/marketplace';
import { ORDER_STATUSES, ORDER_STATUS_LABELS } from '../lib/orders';
import { useRealtimeEvent } from '../lib/useRealtime';
import { customerService } from '../services/customerService';

const PAGE_LIMIT = 10;

const PAYMENT_FILTERS = [
  { value: 'PENDING', label: 'Payment pending' },
  { value: 'PAID', label: 'Paid' },
  { value: 'FAILED', label: 'Payment failed' },
  { value: 'REFUNDED', label: 'Refunded' },
  { value: 'PARTIALLY_REFUNDED', label: 'Partially refunded' },
];

function OrdersSkeleton() {
  return (
    <div role="status" aria-label="Loading orders" className="space-y-4">
      {Array.from({ length: 3 }).map((_, index) => (
        <div key={index} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
          <div className="flex items-center justify-between gap-3">
            <div>
              <Skeleton className="h-4 w-36" />
              <Skeleton className="mt-2 h-3 w-28" />
            </div>
            <Skeleton className="h-6 w-24 rounded-full" />
          </div>
          <div className="mt-4 flex items-center gap-3">
            <Skeleton className="h-12 w-12 rounded-lg" />
            <div className="flex-1">
              <Skeleton className="h-3.5 w-2/3" />
              <Skeleton className="mt-2 h-3 w-24" />
            </div>
            <Skeleton className="h-4 w-20" />
          </div>
        </div>
      ))}
      <span className="sr-only">Loading your orders…</span>
    </div>
  );
}

export default function OrdersPage() {
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();

  const statusFilter = searchParams.get('status') || '';
  const paymentFilter = searchParams.get('paymentStatus') || '';
  const searchQuery = searchParams.get('search') || '';
  const page = Math.max(1, Number(searchParams.get('page')) || 1);

  const [searchInput, setSearchInput] = useState(searchQuery);
  const [orders, setOrders] = useState([]);
  const [meta, setMeta] = useState(null);
  const [status, setStatus] = useState('loading');
  const [loadError, setLoadError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const requestRef = useRef(0);

  const placedOrders = Array.isArray(location.state?.placedOrders) ? location.state.placedOrders : null;
  const placedPaymentMethod = location.state?.paymentMethod || null;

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

  const fetchOrders = useCallback(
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
        const result = await customerService.getOrders({
          status: statusFilter,
          paymentStatus: paymentFilter,
          search: searchQuery,
          page,
          limit: PAGE_LIMIT,
        });
        if (requestRef.current !== requestId) return;
        setOrders(result.items);
        setMeta(result.meta);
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
    [statusFilter, paymentFilter, searchQuery, page],
  );

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  useRealtimeEvent('order:status-updated', () => fetchOrders({ silent: true }));
  useRealtimeEvent('order:payment-updated', () => fetchOrders({ silent: true }));
  useRealtimeEvent('realtime:connected', () => fetchOrders({ silent: true }));

  const hasFilters = Boolean(statusFilter || paymentFilter || searchQuery);

  const handleSearchSubmit = (event) => {
    event.preventDefault();
    updateParams({ search: searchInput.trim(), page: 1 });
  };

  const clearFilters = () => {
    setSearchInput('');
    setSearchParams(new URLSearchParams(), { replace: true });
  };

  return (
    <div>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-700">Purchases</p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            My orders
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600">
            Track deliveries, view payment and refund status, and manage each order from one place.
          </p>
        </div>
        <Link
          to="/products"
          className="inline-flex shrink-0 items-center justify-center gap-2 self-start rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition-colors hover:bg-slate-50 sm:self-auto"
        >
          <ShoppingBag className="h-4 w-4" aria-hidden="true" />
          Continue shopping
        </Link>
      </div>

      {placedOrders && placedOrders.length > 0 ? (
        <Alert
          variant="success"
          title={`${placedOrders.length} order${placedOrders.length === 1 ? '' : 's'} placed successfully`}
          className="mt-5"
        >
          <ul className="mt-1 space-y-1.5">
            {placedOrders.map((order) => (
              <li key={order.id} className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <Link
                  to={`/account/orders/${order.id}`}
                  className="font-bold underline underline-offset-2"
                >
                  {order.orderNumber}
                </Link>
                <span>
                  {order.sellerName ? `from ${order.sellerName}` : ''} ·{' '}
                  {formatPrice(order.total)}
                </span>
              </li>
            ))}
          </ul>
          {placedPaymentMethod === 'ONLINE' ? (
            <p className="mt-1.5">
              These orders use online payment. Open each order to complete its payment.
            </p>
          ) : null}
        </Alert>
      ) : null}

      <section
        aria-label="Order filters"
        className="mt-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-card sm:p-5"
      >
        <form onSubmit={handleSearchSubmit} className="grid gap-3 md:grid-cols-[minmax(0,1fr)_200px_200px_auto] md:items-end">
          <div>
            <label htmlFor="order-search" className="mb-1.5 block text-xs font-semibold text-slate-600">
              Search by order number
            </label>
            <div className="flex gap-2">
              <input
                id="order-search"
                type="search"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="e.g. ORD-2026..."
                maxLength={120}
                className="block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
              />
            </div>
          </div>

          <div>
            <label htmlFor="order-status-filter" className="mb-1.5 block text-xs font-semibold text-slate-600">
              Order status
            </label>
            <select
              id="order-status-filter"
              value={statusFilter}
              onChange={(event) => updateParams({ status: event.target.value, page: 1 })}
              className="block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
            >
              <option value="">All statuses</option>
              {ORDER_STATUSES.map((value) => (
                <option key={value} value={value}>
                  {ORDER_STATUS_LABELS[value] || value}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="order-payment-filter" className="mb-1.5 block text-xs font-semibold text-slate-600">
              Payment status
            </label>
            <select
              id="order-payment-filter"
              value={paymentFilter}
              onChange={(event) => updateParams({ paymentStatus: event.target.value, page: 1 })}
              className="block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
            >
              <option value="">All payments</option>
              {PAYMENT_FILTERS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex gap-2 md:justify-end">
            <Button type="submit" variant="secondary" className="w-full md:w-auto">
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

      <div className="mt-6">
        {status === 'loading' ? <OrdersSkeleton /> : null}

        {status === 'error' ? (
          <Alert variant="error" title="We couldn't load your orders">
            {loadError?.message || 'Please try again.'}
            <div className="mt-3">
              <Button variant="secondary" size="sm" onClick={() => fetchOrders()}>
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                Try again
              </Button>
            </div>
          </Alert>
        ) : null}

        {status === 'ready' && orders.length === 0 ? (
          hasFilters ? (
            <EmptyState
              icon={Filter}
              title="No orders match these filters"
              description="Try a different status, payment status or order number."
              action={
                <Button variant="secondary" onClick={clearFilters}>
                  Clear filters
                </Button>
              }
            />
          ) : (
            <EmptyState
              icon={Package}
              title="No orders yet"
              description="When you buy something, your orders will appear here with tracking and payment details."
              action={
                <Link
                  to="/products"
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand-700 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-800"
                >
                  <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                  Start shopping
                </Link>
              }
            />
          )
        ) : null}

        {status === 'ready' && orders.length > 0 ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-medium text-slate-500">
                {Number(meta?.total) || orders.length} order
                {(Number(meta?.total) || orders.length) === 1 ? '' : 's'} found
              </p>
              {refreshing ? (
                <p className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500" role="status">
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  Refreshing orders…
                </p>
              ) : null}
            </div>
            <div className="mt-3 grid gap-4">
              {orders.map((order) => (
                <OrderCard key={order.id} order={order} />
              ))}
            </div>
            <Pagination
              meta={meta}
              onPageChange={(nextPage) => {
                if (nextPage >= 1 && nextPage !== page) updateParams({ page: nextPage });
              }}
              className="mt-6"
              itemLabel="orders"
              ariaLabel="Order pagination"
            />
          </>
        ) : null}
      </div>

      {placedOrders && placedOrders.length > 0 && status === 'ready' && orders.length === 0 && !hasFilters ? (
        <p className="mt-4 flex items-center gap-1.5 text-xs text-slate-500">
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
          Your new orders will appear here after the list refreshes.
        </p>
      ) : null}
    </div>
  );
}
