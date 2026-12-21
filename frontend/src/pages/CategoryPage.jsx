import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, FolderOpen, RefreshCw, Store } from 'lucide-react';
import Alert from '../components/ui/Alert';
import Breadcrumbs from '../components/ui/Breadcrumbs';
import Button from '../components/ui/Button';
import EmptyState from '../components/ui/EmptyState';
import { PageLoader } from '../components/ui/Loading';
import SafeImage from '../components/ui/SafeImage';
import ProductListing from '../components/marketplace/ProductListing';
import { getApiError } from '../lib/errors';
import { getCategoryListingCount } from '../lib/marketplace';
import { marketplaceService } from '../services/marketplaceService';

export default function CategoryPage() {
  const { identifier } = useParams();
  const [category, setCategory] = useState(null);
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    setStatus('loading');
    setError(null);
    setCategory(null);
    marketplaceService
      .getCategory(identifier)
      .then((result) => {
        if (!active) return;
        setCategory(result);
        setStatus('ready');
      })
      .catch((fetchError) => {
        if (!active) return;
        setError(getApiError(fetchError));
        setStatus('error');
      });
    return () => {
      active = false;
    };
  }, [identifier, reloadKey]);

  if (status === 'loading') {
    return (
      <div className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <PageLoader label="Loading category…" />
      </div>
    );
  }

  if (status === 'error') {
    const notFound = error?.status === 404;
    return (
      <div className="mx-auto w-full max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
        <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'Categories', to: '/categories' }, { label: 'Category' }]} />
        {notFound ? (
          <EmptyState
            className="mt-8"
            icon={FolderOpen}
            title="This category is not available"
            description="It may have been deactivated or removed from the marketplace. Browse the active categories to keep shopping."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Link
                  to="/categories"
                  className="inline-flex items-center justify-center rounded-xl bg-brand-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-800"
                >
                  Browse categories
                </Link>
                <Link
                  to="/products"
                  className="inline-flex items-center justify-center rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Browse all products
                </Link>
              </div>
            }
          />
        ) : (
          <Alert variant="error" title="We couldn't load this category" className="mt-8">
            {error?.message || 'Please try again.'}
            <div className="mt-3">
              <Button variant="secondary" size="sm" onClick={() => setReloadKey((key) => key + 1)}>
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                Try again
              </Button>
            </div>
          </Alert>
        )}
      </div>
    );
  }

  if (!category) return null;

  const breadcrumbs = [{ label: 'Home', to: '/' }, { label: 'Categories', to: '/categories' }];
  const listingCount = getCategoryListingCount(category);
  if (category.parent) {
    breadcrumbs.push({ label: category.parent.name, to: `/categories/${category.parent.slug}` });
  }
  breadcrumbs.push({ label: category.name });

  return (
    <div>
      <section className="border-b border-slate-200 bg-white">
        <div className="mx-auto w-full max-w-7xl px-4 py-7 sm:px-6 lg:px-8">
          <Breadcrumbs items={breadcrumbs} />
          <div className="mt-5 grid gap-6 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
            <div className="max-w-3xl">
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-700">Category</p>
              <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
                {category.name}
              </h1>
              {category.description ? (
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{category.description}</p>
              ) : null}
              <div className="mt-4 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                <span>
                  {listingCount} listing{listingCount === 1 ? '' : 's'}
                </span>
                {category.parent ? (
                  <Link
                    to={`/categories/${category.parent.slug}`}
                    className="inline-flex items-center gap-1 font-semibold text-brand-700 hover:text-brand-900"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    Back to {category.parent.name}
                  </Link>
                ) : null}
              </div>
            </div>
            {category.imageUrl ? (
              <div className="hidden h-32 w-56 overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 shadow-card lg:block">
                <SafeImage src={category.imageUrl} alt={category.name} />
              </div>
            ) : (
              <span className="hidden h-28 w-28 items-center justify-center rounded-2xl bg-brand-50 text-brand-700 lg:flex">
                <Store className="h-10 w-10" aria-hidden="true" />
              </span>
            )}
          </div>

          {category.children?.length > 0 ? (
            <nav className="mt-6 border-t border-slate-100 pt-5" aria-label={`${category.name} subcategories`}>
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-slate-500">Subcategories</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <span className="rounded-full bg-brand-700 px-3 py-1.5 text-xs font-semibold text-white">
                  All {category.name}
                </span>
                {category.children.map((child) => (
                  <Link
                    key={child.id}
                    to={`/categories/${child.slug}`}
                    className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-brand-200 hover:bg-brand-50 hover:text-brand-800"
                  >
                    {child.name}
                    {Number(child.productCount) > 0 ? ` (${child.productCount})` : ''}
                  </Link>
                ))}
              </div>
            </nav>
          ) : null}
        </div>
      </section>

      <div className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <ProductListing fixedCategory={category.slug} includeCategoryFilter={false} />
      </div>
    </div>
  );
}
