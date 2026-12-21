import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Layers, RefreshCw } from 'lucide-react';
import Alert from '../components/ui/Alert';
import Breadcrumbs from '../components/ui/Breadcrumbs';
import Button from '../components/ui/Button';
import EmptyState from '../components/ui/EmptyState';
import { Skeleton } from '../components/ui/Loading';
import CategoryCard from '../components/marketplace/CategoryCard';
import { getApiError } from '../lib/errors';
import { marketplaceService } from '../services/marketplaceService';

export default function CategoriesPage() {
  const [categories, setCategories] = useState([]);
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    setStatus('loading');
    setError(null);
    marketplaceService
      .getCategories()
      .then((items) => {
        if (!active) return;
        setCategories(items);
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
  }, [reloadKey]);

  const departmentsWithChildren = categories.filter((category) => category.children?.length > 0);

  return (
    <div>
      <section className="border-b border-slate-200 bg-white">
        <div className="mx-auto w-full max-w-7xl px-4 py-9 sm:px-6 lg:px-8">
          <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'Categories' }]} />
          <div className="mt-5 max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-700">Browse the bazaar</p>
            <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
              Shop by category
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Explore departments and dive into subcategories to find the right pre-loved item faster.
            </p>
          </div>
        </div>
      </section>

      <div className="mx-auto w-full max-w-7xl space-y-12 px-4 py-10 sm:px-6 lg:px-8">
        {status === 'loading' ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3" aria-label="Loading categories">
            {Array.from({ length: 6 }).map((_, index) => (
              <div key={index} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card">
                <Skeleton className="aspect-[16/10] w-full rounded-none" />
                <div className="space-y-3 p-4">
                  <Skeleton className="h-4 w-2/3" />
                  <Skeleton className="h-3 w-full" />
                  <Skeleton className="h-3 w-4/5" />
                </div>
              </div>
            ))}
          </div>
        ) : status === 'error' ? (
          <Alert variant="error" title="Categories could not be loaded">
            {error?.message || 'Please try again.'}
            <div className="mt-3">
              <Button variant="secondary" size="sm" onClick={() => setReloadKey((key) => key + 1)}>
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                Try again
              </Button>
            </div>
          </Alert>
        ) : categories.length === 0 ? (
          <EmptyState
            icon={Layers}
            title="No categories to browse yet"
            description="Categories will appear here once they are added to the marketplace."
            action={
              <Link
                to="/products"
                className="inline-flex items-center justify-center rounded-xl bg-brand-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-800"
              >
                Browse all products
              </Link>
            }
          />
        ) : (
          <>
            <section>
              <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">Departments</h2>
              <p className="mt-1.5 text-sm text-slate-600">Pick a department to see its listings.</p>
              <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {categories.map((category) => (
                  <CategoryCard key={category.id} category={category} />
                ))}
              </div>
            </section>

            {departmentsWithChildren.length > 0 ? (
              <section>
                <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">Subcategories</h2>
                <p className="mt-1.5 text-sm text-slate-600">Jump straight into a more specific section.</p>
                <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {departmentsWithChildren.map((category) => (
                    <div key={category.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
                      <div className="flex items-center justify-between gap-3">
                        <h3 className="font-bold text-slate-900">{category.name}</h3>
                        <Link
                          to={`/categories/${category.slug}`}
                          className="text-xs font-bold text-brand-700 hover:text-brand-900"
                        >
                          View all
                        </Link>
                      </div>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {category.children.map((child) => (
                          <Link
                            key={child.id}
                            to={`/categories/${child.slug}`}
                            className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-brand-200 hover:bg-brand-50 hover:text-brand-800"
                          >
                            {child.name}
                          </Link>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}
