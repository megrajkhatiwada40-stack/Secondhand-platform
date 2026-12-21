import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, Package, RefreshCw, Search, X } from 'lucide-react';
import Button from '../components/ui/Button';
import EmptyState from '../components/ui/EmptyState';
import Pagination from '../components/ui/Pagination';
import SafeImage from '../components/ui/SafeImage';
import { AdminErrorState, AdminListSkeleton, AdminPageHeader, AdminStatusBadge } from '../components/admin/AdminUI';
import { ProductStatusBadge } from '../components/seller/SellerUI';
import { getApiError } from '../lib/errors';
import { formatDate } from '../lib/format';
import { formatPrice, getConditionLabel, getPrimaryImage } from '../lib/marketplace';
import { PRODUCT_STATUSES, PRODUCT_STATUS_LABELS } from '../lib/seller';
import { adminService } from '../services/adminService';

const PAGE_LIMIT = 10;

export default function AdminProductsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const statusFilter = searchParams.get('status') || '';
  const visibility = searchParams.get('visibility') || '';
  const searchQuery = searchParams.get('search') || '';
  const page = Math.max(1, Number(searchParams.get('page')) || 1);

  const [searchInput, setSearchInput] = useState(searchQuery);
  const [products, setProducts] = useState([]);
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
        const result = await adminService.getProducts({
          status: statusFilter,
          isHidden: visibility === 'hidden' ? true : visibility === 'visible' ? false : undefined,
          search: searchQuery,
          page,
          limit: PAGE_LIMIT,
        });
        setProducts(result.items);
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
    [statusFilter, visibility, searchQuery, page],
  );

  useEffect(() => {
    load();
  }, [load]);

  const hasFilters = Boolean(statusFilter || visibility || searchQuery);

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
        eyebrow="Catalog"
        title="Products"
        description="Moderate every listing, including drafts, hidden items and archived products. Open a product for images, details and moderation history."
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
        aria-label="Product filters"
        className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card sm:p-5"
      >
        <form
          onSubmit={handleSearchSubmit}
          className="grid gap-3 md:grid-cols-[minmax(0,1fr)_190px_160px_auto] md:items-end"
        >
          <div>
            <label htmlFor="admin-product-search" className="mb-1.5 block text-xs font-semibold text-slate-600">
              Search products
            </label>
            <input
              id="admin-product-search"
              type="search"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Title, brand or model"
              maxLength={120}
              className="block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
            />
          </div>
          <div>
            <label htmlFor="admin-product-status" className="mb-1.5 block text-xs font-semibold text-slate-600">
              Listing status
            </label>
            <select
              id="admin-product-status"
              value={statusFilter}
              onChange={(event) => updateParams({ status: event.target.value, page: 1 })}
              className="block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
            >
              <option value="">All statuses</option>
              {PRODUCT_STATUSES.map((value) => (
                <option key={value} value={value}>
                  {PRODUCT_STATUS_LABELS[value]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="admin-product-visibility" className="mb-1.5 block text-xs font-semibold text-slate-600">
              Visibility
            </label>
            <select
              id="admin-product-visibility"
              value={visibility}
              onChange={(event) => updateParams({ visibility: event.target.value, page: 1 })}
              className="block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
            >
              <option value="">All listings</option>
              <option value="visible">Not hidden</option>
              <option value="hidden">Hidden</option>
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

      {status === 'loading' ? <AdminListSkeleton label="Loading products…" /> : null}

      {status === 'error' ? (
        <AdminErrorState
          title="We couldn't load products"
          error={loadError}
          onRetry={() => load()}
        />
      ) : null}

      {status === 'ready' && products.length === 0 ? (
        <EmptyState
          icon={Package}
          title="No products found"
          description={
            hasFilters
              ? 'Try a different search or clear the filters.'
              : 'Seller listings will appear here once they are created.'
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

      {status === 'ready' && products.length > 0 ? (
        <>
          <ul className="space-y-3">
            {products.map((product) => {
              const image = getPrimaryImage(product);
              const sellerName =
                product.seller?.salespersonProfile?.businessName ||
                product.seller?.fullName ||
                'Unknown seller';
              return (
                <li
                  key={product.id}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card sm:p-5"
                >
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                    <div className="h-20 w-24 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
                      <SafeImage src={image?.url} alt="" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          to={`/admin/products/${product.id}`}
                          className="text-sm font-extrabold text-slate-900 hover:text-brand-700"
                        >
                          {product.title}
                        </Link>
                        <ProductStatusBadge status={product.status} />
                        {product.isHidden ? (
                          <AdminStatusBadge status="INACTIVE" label="Hidden" />
                        ) : null}
                      </div>
                      <p className="mt-1 text-xs text-slate-600">
                        {sellerName} · {product.category?.name || 'Uncategorised'} ·{' '}
                        {getConditionLabel(product.condition)}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        Stock {Number(product.stock) || 0} · Views {Number(product.viewsCount) || 0} · Sold{' '}
                        {Number(product.soldCount) || 0} · Created {formatDate(product.createdAt)}
                      </p>
                      {product.rejectionReason ? (
                        <p className="mt-1 text-xs font-medium text-red-700">
                          Rejected: {product.rejectionReason}
                        </p>
                      ) : null}
                    </div>
                    <div className="flex shrink-0 items-center justify-between gap-4 sm:flex-col sm:items-end">
                      <p className="text-base font-extrabold text-slate-900">
                        {formatPrice(product.price)}
                      </p>
                      <Link
                        to={`/admin/products/${product.id}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-brand-200 bg-brand-50 px-3 py-1.5 text-xs font-semibold text-brand-800 transition-colors hover:bg-brand-100"
                      >
                        Review listing
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
          <Pagination
            meta={meta}
            onPageChange={(nextPage) => updateParams({ page: nextPage })}
            itemLabel="products"
            ariaLabel="Admin product pagination"
          />
        </>
      ) : null}
    </div>
  );
}
