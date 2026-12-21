import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  BadgeCheck,
  CalendarDays,
  MapPin,
  Package,
  RefreshCw,
  Star,
  Store,
} from 'lucide-react';
import Alert from '../components/ui/Alert';
import Avatar from '../components/ui/Avatar';
import Breadcrumbs from '../components/ui/Breadcrumbs';
import Button, { buttonClasses } from '../components/ui/Button';
import EmptyState from '../components/ui/EmptyState';
import { PageLoader, ProductGridSkeleton } from '../components/ui/Loading';
import Pagination from '../components/ui/Pagination';
import ContactSellerButton from '../components/marketplace/ContactSellerButton';
import ProductCard from '../components/marketplace/ProductCard';
import { getApiError } from '../lib/errors';
import { marketplaceService } from '../services/marketplaceService';

const LISTINGS_PER_PAGE = 12;

function formatMemberSince(value) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }).format(date);
}

export default function SalespersonPage() {
  const { id } = useParams();

  const [profile, setProfile] = useState(null);
  const [profileStatus, setProfileStatus] = useState('loading');
  const [profileError, setProfileError] = useState(null);
  const [profileReloadKey, setProfileReloadKey] = useState(0);

  const [products, setProducts] = useState([]);
  const [meta, setMeta] = useState({ page: 1, total: 0, totalPages: 0 });
  const [productsStatus, setProductsStatus] = useState('loading');
  const [productsError, setProductsError] = useState(null);
  const [page, setPage] = useState(1);
  const [productsReloadKey, setProductsReloadKey] = useState(0);

  useEffect(() => {
    setPage(1);
  }, [id]);

  useEffect(() => {
    let active = true;
    setProfileStatus('loading');
    setProfileError(null);
    setProfile(null);
    marketplaceService
      .getSalesperson(id)
      .then((result) => {
        if (!active) return;
        setProfile(result);
        setProfileStatus('ready');
      })
      .catch((fetchError) => {
        if (!active) return;
        setProfileError(getApiError(fetchError));
        setProfileStatus('error');
      });
    return () => {
      active = false;
    };
  }, [id, profileReloadKey]);

  useEffect(() => {
    if (profileStatus !== 'ready') return undefined;
    let active = true;
    setProductsStatus('loading');
    setProductsError(null);
    marketplaceService
      .getProducts({ sellerId: id, sort: 'newest', page, limit: LISTINGS_PER_PAGE })
      .then(({ items, meta: resultMeta }) => {
        if (!active) return;
        setProducts(items);
        setMeta(resultMeta || { page, total: items.length, totalPages: 1 });
        setProductsStatus('ready');
      })
      .catch((fetchError) => {
        if (!active) return;
        setProductsError(getApiError(fetchError));
        setProductsStatus('error');
      });
    return () => {
      active = false;
    };
  }, [id, page, profileStatus, productsReloadKey]);

  if (profileStatus === 'loading') {
    return (
      <div className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <PageLoader label="Loading seller profile…" />
      </div>
    );
  }

  if (profileStatus === 'error') {
    const notFound = profileError?.status === 404;
    return (
      <div className="mx-auto w-full max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
        <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'Seller' }]} />
        {notFound ? (
          <EmptyState
            className="mt-8"
            icon={Store}
            title="This seller is not available"
            description="The seller profile may not be approved yet, may be suspended, or may no longer exist."
            action={
              <Link to="/products" className={buttonClasses({ variant: 'primary' })}>
                Browse products
              </Link>
            }
          />
        ) : (
          <Alert variant="error" title="We couldn't load this seller" className="mt-8">
            {profileError?.message || 'Please try again.'}
            <div className="mt-3">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setProfileReloadKey((key) => key + 1)}
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                Try again
              </Button>
            </div>
          </Alert>
        )}
      </div>
    );
  }

  if (!profile) return null;

  const sellerProfile = profile.profile || {};
  const stats = profile.stats || {};
  const displayName = sellerProfile.businessName || profile.fullName || 'Local seller';
  const memberSince = formatMemberSince(profile.memberSince);
  const ratingAvg = Number(stats.ratingAvg) || 0;
  const reviewCount = Number(stats.reviewCount) || 0;

  return (
    <div>
      <section className="border-b border-slate-200 bg-gradient-to-br from-brand-50/70 via-white to-amber-50/40">
        <div className="mx-auto w-full max-w-7xl px-4 py-7 sm:px-6 lg:px-8 lg:py-10">
          <Breadcrumbs
            items={[{ label: 'Home', to: '/' }, { label: displayName }]}
          />

          <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-start">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
              <Avatar name={profile.fullName || displayName} src={profile.avatarUrl} size="xl" className="ring-4 ring-white" />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full bg-brand-700 px-2.5 py-1 text-[11px] font-bold text-white">
                    <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    Verified seller
                  </span>
                  {sellerProfile.city ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 ring-1 ring-slate-200">
                      <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                      {sellerProfile.city}
                    </span>
                  ) : null}
                </div>
                <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
                  {displayName}
                </h1>
                <p className="mt-1 text-sm font-medium text-slate-600">{profile.fullName}</p>
                {sellerProfile.description ? (
                  <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-600">
                    {sellerProfile.description}
                  </p>
                ) : null}
                {memberSince ? (
                  <p className="mt-3 inline-flex items-center gap-1.5 text-xs text-slate-500">
                    <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                    Selling on Hamro Naya Bazar since {memberSince}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row lg:flex-col">
              <ContactSellerButton
                sellerId={profile.id}
                sellerName={displayName}
                variant="primary"
                size="lg"
              />
              <a href="#seller-listings" className={buttonClasses({ variant: 'secondary', size: 'lg' })}>
                <Package className="h-4 w-4" aria-hidden="true" />
                Browse listings
              </a>
            </div>
          </div>

          <dl className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white/90 p-4 shadow-sm">
              <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Active listings</dt>
              <dd className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900">
                {Number(stats.activeListings) || 0}
              </dd>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white/90 p-4 shadow-sm">
              <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Items sold</dt>
              <dd className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900">
                {Number(stats.itemsSold) || 0}
              </dd>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white/90 p-4 shadow-sm">
              <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Average rating</dt>
              <dd className="mt-1 flex items-center gap-2">
                <Star
                  className={`h-5 w-5 ${
                    ratingAvg > 0 ? 'fill-amber-400 text-amber-400' : 'text-slate-300'
                  }`}
                  aria-hidden="true"
                />
                <span className="text-2xl font-extrabold tracking-tight text-slate-900">
                  {ratingAvg > 0 ? ratingAvg.toFixed(1) : 'New'}
                </span>
              </dd>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white/90 p-4 shadow-sm">
              <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Reviews</dt>
              <dd className="mt-1">
                <span className="text-2xl font-extrabold tracking-tight text-slate-900">
                  {reviewCount}
                </span>
                <span className="ml-2 text-xs font-medium text-slate-500">
                  customer review{reviewCount === 1 ? '' : 's'}
                </span>
              </dd>
            </div>
          </dl>
        </div>
      </section>

      <section
        id="seller-listings"
        className="mx-auto w-full max-w-7xl scroll-mt-20 px-4 py-10 sm:px-6 lg:px-8"
        aria-labelledby="seller-listings-heading"
      >
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-700">Shop with {displayName}</p>
            <h2 id="seller-listings-heading" className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
              Active listings
            </h2>
          </div>
          {productsStatus === 'ready' && products.length > 0 ? (
            <p className="text-sm text-slate-500">
              {meta.total} listing{meta.total === 1 ? '' : 's'}
            </p>
          ) : null}
        </div>

        <div className="mt-6">
          {productsStatus === 'loading' ? (
            <ProductGridSkeleton count={4} />
          ) : productsStatus === 'error' ? (
            <Alert variant="error" title="Listings could not be loaded">
              {productsError?.message || 'Please try again.'}
              <div className="mt-3">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setProductsReloadKey((key) => key + 1)}
                >
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                  Try again
                </Button>
              </div>
            </Alert>
          ) : products.length === 0 ? (
            <EmptyState
              icon={Package}
              title="No active listings right now"
              description="This seller does not have any approved, available listings at the moment. Check back soon."
              action={
                <Link to="/products" className={buttonClasses({ variant: 'secondary' })}>
                  Browse all products
                </Link>
              }
            />
          ) : (
            <>
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {products.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>
              <Pagination
                meta={meta}
                onPageChange={(nextPage) => {
                  if (nextPage >= 1 && nextPage !== page) setPage(nextPage);
                }}
                className="mt-9"
              />
            </>
          )}
        </div>
      </section>
    </div>
  );
}
