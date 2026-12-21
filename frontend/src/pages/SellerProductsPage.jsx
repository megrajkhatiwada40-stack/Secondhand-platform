import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Eye,
  Package,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import Alert from '../components/ui/Alert';
import Button, { buttonClasses } from '../components/ui/Button';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import EmptyState from '../components/ui/EmptyState';
import { Skeleton } from '../components/ui/Loading';
import Pagination from '../components/ui/Pagination';
import SafeImage from '../components/ui/SafeImage';
import { useToast } from '../components/ui/ToastProvider';
import { ProductStatusBadge, SellerApprovalNotice } from '../components/seller/SellerUI';
import { getApiError } from '../lib/errors';
import { formatDate } from '../lib/format';
import { formatPrice, getPrimaryImage } from '../lib/marketplace';
import { PRODUCT_STATUSES, getProductStatusLabel } from '../lib/seller';
import { sellerService } from '../services/sellerService';

const PAGE_LIMIT = 10;

function ProductsSkeleton() {
  return (
    <div role="status" aria-label="Loading products" className="space-y-3">
      {Array.from({ length: 3 }).map((_, index) => (
        <div key={index} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
          <div className="flex items-center gap-3">
            <Skeleton className="h-16 w-16 rounded-xl" />
            <div className="flex-1">
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="mt-2 h-3 w-1/3" />
            </div>
          </div>
        </div>
      ))}
      <span className="sr-only">Loading your products…</span>
    </div>
  );
}

export default function SellerProductsPage() {
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const statusFilter = searchParams.get('status') || '';
  const searchQuery = searchParams.get('search') || '';
  const page = Math.max(1, Number(searchParams.get('page')) || 1);

  const [searchInput, setSearchInput] = useState(searchQuery);
  const [profile, setProfile] = useState(null);
  const [profileStatus, setProfileStatus] = useState('loading');
  const [approved, setApproved] = useState(false);
  const [products, setProducts] = useState([]);
  const [meta, setMeta] = useState(null);
  const [status, setStatus] = useState('loading');
  const [loadError, setLoadError] = useState(null);
  const [actionId, setActionId] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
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

  const loadProfile = useCallback(async () => {
    setProfileStatus('loading');
    try {
      const data = await sellerService.getProfile();
      setProfile(data);
      setProfileStatus('ready');
      return data;
    } catch (error) {
      setProfileStatus('error');
      setLoadError(getApiError(error));
      return null;
    }
  }, []);

  const fetchProducts = useCallback(
    async ({ silent = false } = {}) => {
      const requestId = requestRef.current + 1;
      requestRef.current = requestId;
      if (!silent) {
        setStatus('loading');
        setLoadError(null);
      }
      try {
        const result = await sellerService.getProducts({
          status: statusFilter,
          search: searchQuery,
          page,
          limit: PAGE_LIMIT,
        });
        if (requestRef.current !== requestId) return;
        setProducts(result.items);
        setMeta(result.meta);
        setStatus('ready');
      } catch (error) {
        if (requestRef.current !== requestId) return;
        if (!silent) {
          setLoadError(getApiError(error));
          setStatus('error');
        }
      }
    },
    [statusFilter, searchQuery, page],
  );

  useEffect(() => {
    let active = true;
    loadProfile().then((data) => {
      if (!active) return;
      if (data?.status === 'APPROVED') setApproved(true);
      else setStatus('gated');
    });
    return () => {
      active = false;
    };
  }, [loadProfile]);

  useEffect(() => {
    if (!approved) return;
    fetchProducts();
  }, [approved, fetchProducts]);

  const handleSubmit = async (product) => {
    if (actionId) return;
    setActionId(product.id);
    try {
      const updated = await sellerService.submitProduct(product.id);
      setProducts((current) =>
        current.map((item) => (item.id === updated.id ? { ...item, ...updated } : item)),
      );
      toast.success('Product submitted for moderation.');
    } catch (error) {
      toast.error(getApiError(error).message);
    } finally {
      setActionId(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      await sellerService.deleteProduct(deleteTarget.id);
      setProducts((current) => current.filter((item) => item.id !== deleteTarget.id));
      toast.success('Product archived. It is no longer visible to customers.');
      setDeleteTarget(null);
      fetchProducts({ silent: true });
    } catch (error) {
      toast.error(getApiError(error).message);
    } finally {
      setDeleting(false);
    }
  };

  const handleSearchSubmit = (event) => {
    event.preventDefault();
    updateParams({ search: searchInput.trim(), page: 1 });
  };

  const clearFilters = () => {
    setSearchInput('');
    setSearchParams(new URLSearchParams(), { replace: true });
  };

  if (profileStatus === 'loading' && status === 'loading') {
    return <ProductsSkeleton />;
  }

  if (profileStatus === 'error' && !profile) {
    return (
      <Alert variant="error" title="We couldn't load your seller profile">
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

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-700">Inventory</p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            Products
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600">
            Create listings, submit them for moderation, and manage stock. Content edits to an
            approved listing go back to review.
          </p>
        </div>
        <Link
          to="/seller/products/new"
          className={buttonClasses({ size: 'md', className: 'self-start sm:self-auto' })}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          New product
        </Link>
      </div>

      <section
        aria-label="Product filters"
        className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card sm:p-5"
      >
        <form
          onSubmit={handleSearchSubmit}
          className="grid gap-3 md:grid-cols-[minmax(0,1fr)_220px_auto] md:items-end"
        >
          <div>
            <label htmlFor="seller-product-search" className="mb-1.5 block text-xs font-semibold text-slate-600">
              Search products
            </label>
            <input
              id="seller-product-search"
              type="search"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Title, brand or model"
              maxLength={120}
              className="block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
            />
          </div>
          <div>
            <label htmlFor="seller-product-status" className="mb-1.5 block text-xs font-semibold text-slate-600">
              Moderation status
            </label>
            <select
              id="seller-product-status"
              value={statusFilter}
              onChange={(event) => updateParams({ status: event.target.value, page: 1 })}
              className="block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
            >
              <option value="">All statuses</option>
              {PRODUCT_STATUSES.map((value) => (
                <option key={value} value={value}>
                  {getProductStatusLabel(value)}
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

      {status === 'loading' ? <ProductsSkeleton /> : null}

      {status === 'error' ? (
        <Alert variant="error" title="We couldn't load your products">
          {loadError?.message || 'Please try again.'}
          <div className="mt-3">
            <Button variant="secondary" size="sm" onClick={() => fetchProducts()}>
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Try again
            </Button>
          </div>
        </Alert>
      ) : null}

      {status === 'ready' && products.length === 0 ? (
        hasFilters ? (
          <EmptyState
            icon={Search}
            title="No products match these filters"
            description="Try a different status or search term."
            action={
              <Button variant="secondary" onClick={clearFilters}>
                Clear filters
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={Package}
            title="No products yet"
            description="Create your first listing. New products start as drafts until you submit them for review."
            action={
              <Link to="/seller/products/new" className={buttonClasses({ size: 'md' })}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                Create a product
              </Link>
            }
          />
        )
      ) : null}

      {status === 'ready' && products.length > 0 ? (
        <>
          <p className="text-xs font-medium text-slate-500">
            {Number(meta?.total) || products.length} product
            {(Number(meta?.total) || products.length) === 1 ? '' : 's'} found
          </p>
          <ul className="space-y-3">
            {products.map((product) => {
              const image = getPrimaryImage(product);
              const canSubmit = ['DRAFT', 'REJECTED'].includes(product.status);
              const canEdit = !['ARCHIVED', 'SOLD'].includes(product.status);
              const canDelete = product.status !== 'ARCHIVED';

              return (
                <li
                  key={product.id}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card"
                >
                  <div className="flex flex-col gap-4 sm:flex-row">
                    <div className="flex min-w-0 flex-1 gap-3">
                      <span className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-slate-100">
                        {image?.url ? (
                          <SafeImage src={image.url} alt={product.title} />
                        ) : (
                          <span className="flex h-full w-full items-center justify-center text-slate-300">
                            <Package className="h-6 w-6" aria-hidden="true" />
                          </span>
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="break-words text-sm font-extrabold text-slate-900">
                            {product.title}
                          </h2>
                          <ProductStatusBadge status={product.status} />
                          {product.isHidden ? (
                            <span className="rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-bold text-red-700 ring-1 ring-inset ring-red-600/20">
                              Hidden
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-1 text-xs text-slate-500">
                          {formatPrice(product.price)} · Stock {product.stock} ·{' '}
                          {product.category?.name || 'No category'} · Created{' '}
                          {formatDate(product.createdAt)}
                        </p>
                        {product.status === 'REJECTED' && product.rejectionReason ? (
                          <p className="mt-2 rounded-xl bg-red-50 px-3 py-2 text-xs leading-relaxed text-red-800">
                            <span className="font-bold">Admin feedback:</span>{' '}
                            {product.rejectionReason}
                          </p>
                        ) : null}
                        {product.status === 'PENDING' ? (
                          <p className="mt-2 text-xs text-amber-700">
                            Waiting for admin review. This listing is not public yet.
                          </p>
                        ) : null}
                        {product.status === 'APPROVED' ? (
                          <p className="mt-2 text-xs text-emerald-700">
                            Live listing. Content changes will require moderation again.
                          </p>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-start gap-2 sm:flex-col sm:items-end">
                      <p className="text-xs font-medium text-slate-500">
                        {Number(product.viewsCount) || 0} views · {Number(product.soldCount) || 0}{' '}
                        sold
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {product.status === 'APPROVED' ? (
                          <Link
                            to={`/products/${product.id}`}
                            className={buttonClasses({ variant: 'ghost', size: 'sm' })}
                          >
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                            View listing
                          </Link>
                        ) : null}
                        {canEdit ? (
                          <Link
                            to={`/seller/products/${product.id}`}
                            className={buttonClasses({ variant: 'secondary', size: 'sm' })}
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                            Manage
                          </Link>
                        ) : null}
                        {canSubmit ? (
                          <Button
                            size="sm"
                            onClick={() => handleSubmit(product)}
                            loading={actionId === product.id}
                            loadingText="Submitting…"
                            disabled={actionId != null && actionId !== product.id}
                          >
                            <Send className="h-3.5 w-3.5" aria-hidden="true" />
                            Submit for review
                          </Button>
                        ) : null}
                        {canDelete ? (
                          <Button
                            variant="outlineDanger"
                            size="sm"
                            onClick={() => setDeleteTarget(product)}
                            aria-label={`Archive ${product.title}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Archive
                          </Button>
                        ) : null}
                      </div>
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
            itemLabel="products"
            ariaLabel="Seller product pagination"
          />
        </>
      ) : null}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Archive this product?"
        description={
          deleteTarget
            ? `"${deleteTarget.title}" will be removed from the public catalog and customers' carts. This action cannot be undone in the seller workspace.`
            : ''
        }
        confirmLabel="Archive product"
        onConfirm={handleDelete}
        onClose={() => {
          if (!deleting) setDeleteTarget(null);
        }}
        loading={deleting}
      />
    </div>
  );
}
