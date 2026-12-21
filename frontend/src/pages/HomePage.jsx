import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BadgeCheck,
  LayoutGrid,
  PackageSearch,
  Search,
  Sparkles,
  Store,
} from 'lucide-react';
import Alert from '../components/ui/Alert';
import Button, { buttonClasses } from '../components/ui/Button';
import EmptyState from '../components/ui/EmptyState';
import { ProductGridSkeleton, Skeleton } from '../components/ui/Loading';
import CategoryCard from '../components/marketplace/CategoryCard';
import ProductCard from '../components/marketplace/ProductCard';
import SalespersonCard from '../components/marketplace/SalespersonCard';
import { getApiError } from '../lib/errors';
import { marketplaceService } from '../services/marketplaceService';
import { useAuthStore } from '../store/authStore';

const EMPTY_DATA = {
  categories: [],
  featured: [],
  recent: [],
  popular: [],
  salespeople: [],
  totalProducts: 0,
  categoryError: null,
  sectionErrors: {},
  globalProductError: null,
};

function SectionHeading({ id, eyebrow, title, description, action }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        {eyebrow ? (
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-700">{eyebrow}</p>
        ) : null}
        <h2 id={id} className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
          {title}
        </h2>
        {description ? <p className="mt-1.5 max-w-2xl text-sm text-slate-600">{description}</p> : null}
      </div>
      {action ? (
        <Link
          to={action.to}
          className="inline-flex shrink-0 items-center gap-1.5 text-sm font-bold text-brand-700 transition-colors hover:text-brand-900"
        >
          {action.label}
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      ) : null}
    </div>
  );
}

function ProductSection({ section, heading, products, error }) {
  const headingId = `${section}-heading`;
  return (
    <section aria-labelledby={headingId}>
      <SectionHeading id={headingId} {...heading} />
      {error ? (
        <Alert variant="error">{error}</Alert>
      ) : products.length > 0 ? (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {products.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      ) : (
        <EmptyState
          icon={PackageSearch}
          title="No products here yet"
          description="New listings will appear as soon as local sellers add them."
          action={
            <Link to="/products" className={buttonClasses({ variant: 'secondary' })}>
              Browse all products
            </Link>
          }
        />
      )}
    </section>
  );
}

export default function HomePage() {
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);
  const [query, setQuery] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(EMPTY_DATA);

  useEffect(() => {
    let active = true;
    setLoading(true);

    async function load() {
      const [categoriesRes, featuredRes, recentRes, popularRes] = await Promise.allSettled([
        marketplaceService.getCategories(),
        marketplaceService.getProducts({ sort: 'rating-desc', limit: 4 }),
        marketplaceService.getProducts({ sort: 'newest', limit: 4 }),
        marketplaceService.getProducts({ sort: 'popular', limit: 4 }),
      ]);

      if (!active) return;

      const categories = categoriesRes.status === 'fulfilled' ? categoriesRes.value : [];
      const featured = featuredRes.status === 'fulfilled' ? featuredRes.value : { items: [], meta: {} };
      const recent = recentRes.status === 'fulfilled' ? recentRes.value : { items: [], meta: {} };
      const popular = popularRes.status === 'fulfilled' ? popularRes.value : { items: [], meta: {} };
      const productResults = [featuredRes, recentRes, popularRes];
      const firstFailure = productResults.find((result) => result.status === 'rejected');
      const anyProductSuccess = productResults.some((result) => result.status === 'fulfilled');

      const combined = [...featured.items, ...recent.items, ...popular.items];
      const sellerIds = [...new Set(combined.map((product) => product.sellerId).filter(Boolean))].slice(0, 4);
      const sellerResults = await Promise.allSettled(
        sellerIds.map((sellerId) => marketplaceService.getSalesperson(sellerId)),
      );

      if (!active) return;

      const salespeople = sellerResults
        .filter((result) => result.status === 'fulfilled')
        .map((result) => result.value);

      const totalFromMeta = [recent, featured, popular]
        .map((result) => Number(result.meta?.total))
        .find((value) => Number.isFinite(value) && value > 0);

      setData({
        categories,
        featured: featured.items,
        recent: recent.items,
        popular: popular.items,
        salespeople,
        totalProducts: totalFromMeta || 0,
        categoryError:
          categoriesRes.status === 'rejected' ? getApiError(categoriesRes.reason).message : null,
        sectionErrors: {
          featured: featuredRes.status === 'rejected' ? getApiError(featuredRes.reason).message : null,
          recent: recentRes.status === 'rejected' ? getApiError(recentRes.reason).message : null,
          popular: popularRes.status === 'rejected' ? getApiError(popularRes.reason).message : null,
        },
        globalProductError:
          !anyProductSuccess && firstFailure ? getApiError(firstFailure.reason).message : null,
      });
      setLoading(false);
    }

    load();
    return () => {
      active = false;
    };
  }, [reloadKey]);

  const handleSearch = (event) => {
    event.preventDefault();
    const trimmed = query.trim();
    navigate(trimmed ? `/products?q=${encodeURIComponent(trimmed)}` : '/products');
  };

  let sellDestination = '/register/salesperson';
  let sellLabel = 'Become a seller';
  if (user?.role === 'SALESPERSON') {
    sellDestination = '/seller';
    sellLabel = 'Open seller workspace';
  } else if (user) {
    sellDestination = '/products';
    sellLabel = 'Explore the marketplace';
  }

  return (
    <div>
      <section className="relative overflow-hidden bg-brand-950 text-white">
        <div className="pointer-events-none absolute -left-32 top-0 h-96 w-96 rounded-full bg-brand-500/25 blur-3xl" aria-hidden="true" />
        <div className="pointer-events-none absolute -right-24 bottom-0 h-80 w-80 rounded-full bg-accent-500/20 blur-3xl" aria-hidden="true" />
        <div className="relative mx-auto grid w-full max-w-7xl gap-10 px-4 py-14 sm:px-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.75fr)] lg:items-center lg:px-8 lg:py-20">
          <div className="animate-fade-up">
            <span className="inline-flex items-center gap-2 rounded-full border border-brand-700 bg-brand-900/70 px-3 py-1.5 text-xs font-semibold text-brand-200">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Quality secondhand finds from local sellers
            </span>
            <h1 className="mt-5 max-w-2xl text-balance text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl lg:text-[3.4rem]">
              New to you. <span className="text-brand-300">Loved again.</span>
            </h1>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-300 sm:text-lg">
              Discover good-condition electronics, books, fashion, home essentials and more from
              trusted local salespeople.
            </p>

            <form onSubmit={handleSearch} className="mt-7 flex max-w-2xl flex-col gap-2 sm:flex-row" role="search">
              <label htmlFor="hero-search" className="sr-only">
                Search products
              </label>
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                <input
                  id="hero-search"
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search phones, books, furniture and more"
                  className="h-12 w-full rounded-xl border-0 bg-white pl-11 pr-4 text-sm text-slate-900 shadow-lift placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-300"
                />
              </div>
              <Button type="submit" variant="light" size="lg" className="h-12 px-6">
                Search
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </form>

            {data.categories.length > 0 ? (
              <div className="mt-5 flex flex-wrap items-center gap-2 text-xs text-slate-300">
                <span className="font-medium text-slate-400">Popular categories:</span>
                {data.categories.slice(0, 4).map((category) => (
                  <Link
                    key={category.id}
                    to={`/categories/${category.slug}`}
                    className="rounded-full border border-brand-800 bg-brand-900/50 px-3 py-1 font-semibold text-brand-100 transition-colors hover:border-brand-600 hover:text-white"
                  >
                    {category.name}
                  </Link>
                ))}
              </div>
            ) : null}
          </div>

          <div className="relative hidden lg:block" aria-hidden="true">
            <div className="ml-auto max-w-sm rounded-3xl border border-brand-800 bg-brand-900/60 p-5 shadow-lift backdrop-blur">
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-2xl bg-white/10 p-4">
                  <Store className="h-5 w-5 text-brand-300" />
                  <p className="mt-3 text-2xl font-extrabold">{loading ? '—' : data.totalProducts}</p>
                  <p className="mt-1 text-xs font-medium text-slate-300">Live listings</p>
                </div>
                <div className="rounded-2xl bg-white/10 p-4">
                  <LayoutGrid className="h-5 w-5 text-accent-300" />
                  <p className="mt-3 text-2xl font-extrabold">{loading ? '—' : data.categories.length}</p>
                  <p className="mt-1 text-xs font-medium text-slate-300">Categories</p>
                </div>
                <div className="rounded-2xl bg-white/10 p-4">
                  <BadgeCheck className="h-5 w-5 text-brand-300" />
                  <p className="mt-3 text-sm font-extrabold">Verified sellers</p>
                  <p className="mt-1 text-xs font-medium text-slate-300">Approved local stores</p>
                </div>
                <div className="rounded-2xl bg-white/10 p-4">
                  <Sparkles className="h-5 w-5 text-accent-300" />
                  <p className="mt-3 text-sm font-extrabold">Local finds</p>
                  <p className="mt-1 text-xs font-medium text-slate-300">Pre-loved quality</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto w-full max-w-7xl space-y-14 px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
        {loading ? (
          <>
            <section aria-label="Loading categories">
              <Skeleton className="h-8 w-56" />
              <Skeleton className="mt-2 h-4 w-80" />
              <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {Array.from({ length: 6 }).map((_, index) => (
                  <div key={index} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card">
                    <Skeleton className="aspect-[16/10] w-full rounded-none" />
                    <div className="space-y-3 p-4">
                      <Skeleton className="h-4 w-2/3" />
                      <Skeleton className="h-3 w-full" />
                    </div>
                  </div>
                ))}
              </div>
            </section>
            <section aria-label="Loading featured products">
              <Skeleton className="h-8 w-56" />
              <Skeleton className="mt-2 h-4 w-80" />
              <ProductGridSkeleton className="mt-6" count={4} />
            </section>
          </>
        ) : (
          <>
            <section>
              <SectionHeading
                eyebrow="Explore"
                title="Browse by category"
                description="Find exactly what you need by browsing our marketplace departments."
                action={{ to: '/categories', label: 'All categories' }}
              />
              {data.categoryError ? (
                <Alert variant="error" title="Categories could not be loaded">
                  {data.categoryError}
                </Alert>
              ) : data.categories.length > 0 ? (
                <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  {data.categories.slice(0, 6).map((category) => (
                    <CategoryCard key={category.id} category={category} />
                  ))}
                </div>
              ) : (
                <EmptyState
                  icon={LayoutGrid}
                  title="No categories yet"
                  description="Categories will appear here once the marketplace catalog is ready."
                />
              )}
            </section>

            {data.globalProductError ? (
              <Alert variant="error" title="Products could not be loaded">
                {data.globalProductError}
                <div className="mt-3">
                  <Button variant="secondary" size="sm" onClick={() => setReloadKey((key) => key + 1)}>
                    Try again
                  </Button>
                </div>
              </Alert>
            ) : (
              <>
                <ProductSection
                  section="featured"
                  heading={{
                    eyebrow: 'Top picks',
                    title: 'Featured finds',
                    description: 'Highly rated listings from across the bazaar.',
                    action: { to: '/products?sort=rating-desc', label: 'See top rated' },
                  }}
                  products={data.featured}
                  error={data.sectionErrors.featured}
                />

                <section className="overflow-hidden rounded-3xl bg-gradient-to-r from-brand-800 to-brand-600 px-6 py-8 text-white shadow-lift sm:px-10 sm:py-10">
                  <div className="flex flex-col items-start gap-6 lg:flex-row lg:items-center lg:justify-between">
                    <div className="max-w-2xl">
                      <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-brand-200">
                        <Store className="h-4 w-4" aria-hidden="true" />
                        Sell on Hamro Naya Bazar
                      </p>
                      <h2 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">
                        Give good things a second home.
                      </h2>
                      <p className="mt-2 text-sm leading-relaxed text-brand-50">
                        Join local salespeople, list items for free and connect with buyers who value
                        quality pre-loved goods.
                      </p>
                    </div>
                    <Link
                      to={sellDestination}
                      className={buttonClasses({ size: 'lg', className: 'shrink-0 bg-white text-brand-800 hover:bg-brand-50' })}
                    >
                      {sellLabel}
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  </div>
                </section>

                <ProductSection
                  section="recent"
                  heading={{
                    eyebrow: 'Just in',
                    title: 'Recently added',
                    description: 'The newest listings from sellers around the community.',
                    action: { to: '/products?sort=newest', label: 'View all new' },
                  }}
                  products={data.recent}
                  error={data.sectionErrors.recent}
                />

                <ProductSection
                  section="popular"
                  heading={{
                    eyebrow: 'Trending',
                    title: 'Popular products',
                    description: 'The listings buyers are checking out the most.',
                    action: { to: '/products?sort=popular', label: 'Browse popular' },
                  }}
                  products={data.popular}
                  error={data.sectionErrors.popular}
                />

                <section>
                  <SectionHeading
                    eyebrow="Meet the sellers"
                    title="Featured salespeople"
                    description="Approved local stores with quality secondhand inventory."
                  />
                  {data.salespeople.length > 0 ? (
                    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                      {data.salespeople.map((salesperson) => (
                        <SalespersonCard key={salesperson.id} salesperson={salesperson} />
                      ))}
                    </div>
                  ) : (
                    <EmptyState
                      icon={Store}
                      title="Seller spotlights are coming soon"
                      description="Approved salespeople will appear here as their stores go live."
                    />
                  )}
                </section>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
