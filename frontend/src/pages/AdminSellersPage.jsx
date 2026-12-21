import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, RefreshCw, Search, Store, X } from 'lucide-react';
import Button from '../components/ui/Button';
import EmptyState from '../components/ui/EmptyState';
import Pagination from '../components/ui/Pagination';
import { AdminErrorState, AdminListSkeleton, AdminPageHeader, AdminStatusBadge } from '../components/admin/AdminUI';
import { SALESPERSON_STATUSES, SALESPERSON_STATUS_LABELS, formatPercent } from '../lib/admin';
import { getApiError } from '../lib/errors';
import { formatDate } from '../lib/format';
import { adminService } from '../services/adminService';

const PAGE_LIMIT = 10;

export default function AdminSellersPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const statusFilter = searchParams.get('status') || '';
  const searchQuery = searchParams.get('search') || '';
  const page = Math.max(1, Number(searchParams.get('page')) || 1);

  const [searchInput, setSearchInput] = useState(searchQuery);
  const [sellers, setSellers] = useState([]);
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
        const result = await adminService.getSalespeople({
          status: statusFilter,
          search: searchQuery,
          page,
          limit: PAGE_LIMIT,
        });
        setSellers(result.items);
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
    [statusFilter, searchQuery, page],
  );

  useEffect(() => {
    load();
  }, [load]);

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
      <AdminPageHeader
        eyebrow="Marketplace"
        title="Sellers"
        description="Review seller applications, approve or reject pending stores, and manage suspended sellers."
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
        aria-label="Seller filters"
        className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card sm:p-5"
      >
        <form
          onSubmit={handleSearchSubmit}
          className="grid gap-3 md:grid-cols-[minmax(0,1fr)_220px_auto] md:items-end"
        >
          <div>
            <label htmlFor="admin-seller-search" className="mb-1.5 block text-xs font-semibold text-slate-600">
              Search sellers
            </label>
            <input
              id="admin-seller-search"
              type="search"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Business, city, owner or email"
              maxLength={120}
              className="block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
            />
          </div>
          <div>
            <label htmlFor="admin-seller-status" className="mb-1.5 block text-xs font-semibold text-slate-600">
              Application status
            </label>
            <select
              id="admin-seller-status"
              value={statusFilter}
              onChange={(event) => updateParams({ status: event.target.value, page: 1 })}
              className="block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
            >
              <option value="">All statuses</option>
              {SALESPERSON_STATUSES.map((value) => (
                <option key={value} value={value}>
                  {SALESPERSON_STATUS_LABELS[value]}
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

      {status === 'loading' ? <AdminListSkeleton label="Loading sellers…" /> : null}

      {status === 'error' ? (
        <AdminErrorState
          title="We couldn't load sellers"
          error={loadError}
          onRetry={() => load()}
        />
      ) : null}

      {status === 'ready' && sellers.length === 0 ? (
        <EmptyState
          icon={Store}
          title="No sellers found"
          description={
            hasFilters
              ? 'Try a different search or clear the filters.'
              : 'Seller applications will appear here when people apply to sell.'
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

      {status === 'ready' && sellers.length > 0 ? (
        <>
          <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card">
            {sellers.map((seller) => (
              <li key={seller.id} className="p-4 sm:p-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-extrabold text-slate-900">{seller.businessName}</p>
                      <AdminStatusBadge
                        status={seller.status}
                        label={SALESPERSON_STATUS_LABELS[seller.status] || seller.status}
                      />
                    </div>
                    <p className="mt-1 text-xs text-slate-600">
                      {seller.user?.fullName || 'Owner'} · {seller.user?.email || '—'}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {seller.city || '—'} · Commission{' '}
                      {seller.commissionRate == null ? 'platform default' : formatPercent(seller.commissionRate)} ·{' '}
                      {Number(seller.user?._count?.products) || 0} product
                      {Number(seller.user?._count?.products) === 1 ? '' : 's'} · Applied{' '}
                      {formatDate(seller.createdAt)}
                    </p>
                  </div>
                  <Link
                    to={`/admin/sellers/${seller.id}`}
                    className="inline-flex shrink-0 items-center justify-center gap-1 rounded-lg border border-brand-200 bg-brand-50 px-3 py-1.5 text-xs font-semibold text-brand-800 transition-colors hover:bg-brand-100"
                  >
                    Review seller
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </li>
            ))}
          </ul>
          <Pagination
            meta={meta}
            onPageChange={(nextPage) => updateParams({ page: nextPage })}
            itemLabel="sellers"
            ariaLabel="Seller pagination"
          />
        </>
      ) : null}
    </div>
  );
}
