import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Filter, Receipt, RefreshCw, Search, X } from 'lucide-react';
import Alert from '../components/ui/Alert';
import Button from '../components/ui/Button';
import EmptyState from '../components/ui/EmptyState';
import { Skeleton } from '../components/ui/Loading';
import Pagination from '../components/ui/Pagination';
import { OrderStatusBadge, PaymentStatusBadge } from '../components/customer/StatusBadges';
import { SellerApprovalNotice } from '../components/seller/SellerUI';
import { getApiError } from '../lib/errors';
import { formatDateTime } from '../lib/format';
import { formatPrice } from '../lib/marketplace';
import { ORDER_STATUSES, ORDER_STATUS_LABELS } from '../lib/orders';
import { useRealtimeEvent } from '../lib/useRealtime';
import { sellerService } from '../services/sellerService';

const PAGE_LIMIT = 10;

function OrdersSkeleton() {
  return (
    <div role="status" aria-label="Loading seller orders" className="space-y-3">
      {Array.from({ length: 3 }).map((_, index) => (
        <div key={index} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
          <div className="flex items-center justify-between gap-3">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-6 w-24 rounded-full" />
          </div>
          <Skeleton className="mt-3 h-3 w-56" />
        </div>
      ))}
      <span className="sr-only">Loading orders…</span>
    </div>
  );
}

export default function SellerOrdersPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const statusFilter = searchParams.get('status') || '';
  const searchQuery = searchParams.get('search') || '';
  const page = Math.max(1, Number(searchParams.get('page')) || 1);

  const [searchInput, setSearchInput] = useState(searchQuery);
  const [profile, setProfile] = useState(null);
  const [profileStatus, setProfileStatus] = useState('loading');
  const [approved, setApproved] = useState(false);
  const [orders, setOrders] = useState([]);
  const [meta, setMeta] = useState(null);
  const [status, setStatus] = useState('loading');
  const [loadError, setLoadError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const requestRef = useRef(0);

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
      if (silent) setRefreshing(true);
      else {
        setStatus('loading');
        setLoadError(null);
      }
      try {
        const result = await sellerService.getOrders({
          status: statusFilter,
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
    [statusFilter, searchQuery, page],
  );

  const loadProfile = useCallback(async () => {
    setProfileStatus('loading');
    setLoadError(null);
    try {
      const data = await sellerService.getProfile();
      setProfile(data);
      setProfileStatus('ready');
      if (data?.status === 'APPROVED') {
        setApproved(true);
      } else {
        setApproved(false);
        setStatus('gated');
      }
    } catch (error) {
      setLoadError(getApiError(error));
      setProfileStatus('error');
    }
  }, []);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  useEffect(() => {
    if (!approved) return;
    fetchOrders();
  }, [approved, fetchOrders]);

  const refreshSilently = useCallback(() => {
    if (approved) fetchOrders({ silent: true });
  }, [approved, fetchOrders]);

  useRealtimeEvent('order:status-updated', refreshSilently);
  useRealtimeEvent('order:payment-updated', refreshSilently);
  useRealtimeEvent('realtime:connected', refreshSilently);

  if (profileStatus === 'loading' && status === 'loading') {
    return <OrdersSkeleton />;
  }

  if (profileStatus === 'error') {
    return (
      <Alert variant="error" title="We couldn't load your seller account">
        {loadError?.message || 'Please try again.'}
        <div className="mt-3">
          <Button variant="secondary" size="sm" onClick={loadProfile}>
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Try again
          </Button>
        </div>
      </Alert>
    );
  }

  if (profile && profile.status !== 'APPROVED') {
    return <SellerApprovalNotice profile={profile} />;
  }

  const hasFilters = Boolean(statusFilter || searchQuery);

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
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-700">Fulfillment</p>
        <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
          Orders
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600">
          Orders that contain your products. Advance each order through the seller fulfillment steps.
        </p>
      </div>

      <section
        aria-label="Order filters"
        className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card sm:p-5"
      >
        <form
          onSubmit={handleSearchSubmit}
          className="grid gap-3 md:grid-cols-[minmax(0,1fr)_220px_auto] md:items-end"
        >
          <div>
            <label htmlFor="seller-order-search" className="mb-1.5 block text-xs font-semibold text-slate-600">
              Search by order number
            </label>
            <input
              id="seller-order-search"
              type="search"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="e.g. ORD-2026..."
              maxLength={120}
              className="block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
            />
          </div>
          <div>
            <label htmlFor="seller-order-status" className="mb-1.5 block text-xs font-semibold text-slate-600">
              Order status
            </label>
            <select
              id="seller-order-status"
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
            description="Try a different status or order number."
            action={
              <Button variant="secondary" onClick={clearFilters}>
                Clear filters
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={Receipt}
            title="No orders yet"
            description="When a customer buys your products, the orders will appear here for fulfillment."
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

          <ul className="grid gap-3">
            {orders.map((order) => {
              const itemCount = (order.items || []).reduce(
                (total, item) => total + (Number(item.quantity) || 0),
                0,
              );
              const buyerName = order.buyer?.fullName || 'Customer';
              return (
                <li key={order.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card sm:p-5">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <Link
                        to={`/seller/orders/${order.id}`}
                        className="break-words text-sm font-extrabold text-slate-900 hover:text-brand-700"
                      >
                        {order.orderNumber}
                      </Link>
                      <p className="mt-1 text-xs text-slate-500">
                        {buyerName} · {formatDateTime(order.createdAt)} · {itemCount} item
                        {itemCount === 1 ? '' : 's'}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        <OrderStatusBadge status={order.status} />
                        <PaymentStatusBadge status={order.paymentStatus} />
                      </div>
                      <p className="mt-2 line-clamp-2 text-xs text-slate-600">
                        {(order.items || []).map((item) => item.titleSnapshot).join(', ')}
                      </p>
                    </div>
                    <div className="shrink-0 text-left sm:text-right">
                      <p className="text-sm font-extrabold text-slate-900">{formatPrice(order.total)}</p>
                      <p className="mt-0.5 text-xs font-semibold text-emerald-700">
                        You earn {formatPrice(order.sellerEarning)}
                      </p>
                      <Link
                        to={`/seller/orders/${order.id}`}
                        className="mt-2 inline-flex text-xs font-bold text-brand-700 hover:text-brand-900"
                      >
                        View order details
                      </Link>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>

          <Pagination
            meta={meta}
            onPageChange={(nextPage) => {
              if (nextPage >= 1 && nextPage !== page) updateParams({ page: nextPage });
            }}
            itemLabel="orders"
            ariaLabel="Seller order pagination"
          />
        </>
      ) : null}
    </div>
  );
}
