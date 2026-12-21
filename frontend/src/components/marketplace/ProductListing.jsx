import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Filter,
  PackageSearch,
  RefreshCw,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import Alert from '../ui/Alert';
import Button from '../ui/Button';
import EmptyState from '../ui/EmptyState';
import { ProductGridSkeleton } from '../ui/Loading';
import Pagination from '../ui/Pagination';
import ProductCard from './ProductCard';
import { getApiError } from '../../lib/errors';
import { PRODUCT_CONDITIONS, PRODUCT_SORTS } from '../../lib/marketplace';
import {
  countActiveProductFilters,
  isProductFilterActive,
  productFiltersToApiParams,
  productFiltersToSearchParams,
  readProductQuery,
} from '../../lib/productQuery';
import { marketplaceService } from '../../services/marketplaceService';

function normalizeForForm(filters, includeCategory) {
  return {
    ...filters,
    category: includeCategory ? filters.category : '',
  };
}

function flattenCategoryOptions(categories, depth = 0) {
  return categories.flatMap((category) => [
    {
      value: category.slug,
      label: `${'— '.repeat(depth)}${category.name}`,
    },
    ...flattenCategoryOptions(category.children || [], depth + 1),
  ]);
}

export default function ProductListing({
  fixedCategory = '',
  includeCategoryFilter = true,
  className = '',
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const queryString = searchParams.toString();
  const filters = useMemo(() => readProductQuery(new URLSearchParams(queryString)), [queryString]);

  const [form, setForm] = useState(() => normalizeForForm(filters, includeCategoryFilter));
  const [priceError, setPriceError] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [categories, setCategories] = useState([]);
  const [categoryError, setCategoryError] = useState(null);
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState(null);
  const [data, setData] = useState({ items: [], meta: {} });
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    setForm(normalizeForForm(filters, includeCategoryFilter));
    setPriceError('');
  }, [filters, includeCategoryFilter]);

  useEffect(() => {
    if (!includeCategoryFilter) return undefined;
    let active = true;
    marketplaceService
      .getCategories()
      .then((items) => {
        if (active) {
          setCategories(items);
          setCategoryError(null);
        }
      })
      .catch((fetchError) => {
        if (active) setCategoryError(getApiError(fetchError).message);
      });
    return () => {
      active = false;
    };
  }, [includeCategoryFilter]);

  useEffect(() => {
    let active = true;
    setStatus('loading');
    setError(null);

    const currentFilters = readProductQuery(new URLSearchParams(queryString));
    const apiFilters = {
      ...currentFilters,
      category: fixedCategory || (includeCategoryFilter ? currentFilters.category : ''),
    };

    marketplaceService
      .getProducts(productFiltersToApiParams(apiFilters))
      .then((result) => {
        if (!active) return;
        setData({ items: result.items, meta: result.meta });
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
  }, [queryString, fixedCategory, includeCategoryFilter, reloadKey]);

  const activeCount = countActiveProductFilters(filters, {
    includeCategory: includeCategoryFilter,
  });

  const updateField = (field) => (event) => {
    const value = event.target.value;
    setForm((current) => ({ ...current, [field]: value }));
    if (field === 'minPrice' || field === 'maxPrice') setPriceError('');
  };

  const applyFilters = (nextFilters) => {
    const params = productFiltersToSearchParams({
      ...nextFilters,
      category: includeCategoryFilter ? nextFilters.category : '',
    });
    setSearchParams(params);
  };

  const validatePrices = (values) => {
    const minValue = values.minPrice === '' ? null : Number(values.minPrice);
    const maxValue = values.maxPrice === '' ? null : Number(values.maxPrice);
    if ((minValue != null && (!Number.isFinite(minValue) || minValue < 0)) ||
      (maxValue != null && (!Number.isFinite(maxValue) || maxValue < 0))) {
      setPriceError('Prices must be zero or greater.');
      return false;
    }
    if (minValue != null && maxValue != null && minValue > maxValue) {
      setPriceError('Minimum price cannot be greater than maximum price.');
      return false;
    }
    setPriceError('');
    return true;
  };

  const submitFilters = (event) => {
    event.preventDefault();
    if (!validatePrices(form)) return;
    applyFilters({ ...form, page: 1 });
  };

  const handleSortChange = (event) => {
    const next = { ...form, sort: event.target.value, page: 1 };
    setForm(next);
    if (!validatePrices(next)) return;
    applyFilters(next);
  };

  const clearAll = () => {
    const empty = readProductQuery(new URLSearchParams());
    setForm(normalizeForForm(empty, includeCategoryFilter));
    setPriceError('');
    setSearchParams(new URLSearchParams());
  };

  const changePage = (page) => {
    const next = { ...filters, category: includeCategoryFilter ? filters.category : '', page };
    applyFilters(next);
    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const categoryOptions = flattenCategoryOptions(categories);

  const hasFilters = isProductFilterActive(filters, { includeCategory: includeCategoryFilter });
  const total = Number(data.meta.total) || 0;

  return (
    <div className={className}>
      <form onSubmit={submitFilters} className="flex flex-col gap-2 sm:flex-row" role="search">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <label htmlFor="listing-search" className="sr-only">
            Search products
          </label>
          <input
            id="listing-search"
            type="search"
            value={form.q}
            onChange={updateField('q')}
            placeholder="Search by title, brand, model or description"
            className="h-11 w-full rounded-xl border border-slate-300 bg-white pl-10 pr-4 text-sm text-slate-900 shadow-sm placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/25"
          />
        </div>
        <Button type="submit" size="md" className="h-11 shrink-0 px-5">
          <Search className="h-4 w-4" aria-hidden="true" />
          Search
        </Button>
      </form>

      <div className="mt-5 grid gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
        <div>
          <div className="flex items-center justify-between gap-2 lg:hidden">
            <Button
              variant="secondary"
              onClick={() => setFiltersOpen((open) => !open)}
              aria-expanded={filtersOpen}
              aria-controls="product-filters"
              className="flex-1"
            >
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
              Filters{activeCount > 0 ? ` (${activeCount})` : ''}
            </Button>
            {hasFilters ? (
              <Button variant="ghost" onClick={clearAll}>
                <X className="h-4 w-4" aria-hidden="true" />
                Clear all
              </Button>
            ) : null}
          </div>

          <form
            id="product-filters"
            onSubmit={submitFilters}
            className={`${filtersOpen ? 'block' : 'hidden'} mt-3 space-y-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-card lg:sticky lg:top-24 lg:mt-0 lg:block lg:p-5`}
          >
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              <Filter className="h-4 w-4 text-brand-700" aria-hidden="true" />
              <h2 className="text-sm font-bold text-slate-900">Filter products</h2>
            </div>

            {includeCategoryFilter ? (
              <div>
                <label htmlFor="filter-category" className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Category
                </label>
                <select
                  id="filter-category"
                  value={form.category}
                  onChange={updateField('category')}
                  className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-800 shadow-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/25"
                >
                  <option value="">All categories</option>
                  {categoryOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
                {categoryError ? (
                  <p className="mt-1.5 text-xs text-amber-700">Categories could not be loaded.</p>
                ) : null}
              </div>
            ) : null}

            <fieldset>
              <legend className="mb-2 text-sm font-semibold text-slate-700">Condition</legend>
              <div className="space-y-1.5">
                {PRODUCT_CONDITIONS.map((condition) => (
                  <label
                    key={condition.value}
                    className="flex cursor-pointer items-center gap-2.5 rounded-lg px-1 py-1 text-sm text-slate-700 hover:bg-slate-50"
                  >
                    <input
                      type="radio"
                      name="condition"
                      value={condition.value}
                      checked={form.condition === condition.value}
                      onChange={updateField('condition')}
                      className="h-4 w-4 border-slate-300 text-brand-700 focus:ring-brand-500"
                    />
                    {condition.label}
                  </label>
                ))}
                <label className="flex cursor-pointer items-center gap-2.5 rounded-lg px-1 py-1 text-sm text-slate-700 hover:bg-slate-50">
                  <input
                    type="radio"
                    name="condition"
                    value=""
                    checked={form.condition === ''}
                    onChange={updateField('condition')}
                    className="h-4 w-4 border-slate-300 text-brand-700 focus:ring-brand-500"
                  />
                  Any condition
                </label>
              </div>
            </fieldset>

            <div>
              <span className="mb-1.5 block text-sm font-semibold text-slate-700">Price range (NPR)</span>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="filter-min-price" className="mb-1 block text-xs text-slate-500">
                    Min
                  </label>
                  <input
                    id="filter-min-price"
                    type="number"
                    min="0"
                    step="1"
                    inputMode="numeric"
                    value={form.minPrice}
                    onChange={updateField('minPrice')}
                    placeholder="0"
                    className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-800 shadow-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/25"
                  />
                </div>
                <div>
                  <label htmlFor="filter-max-price" className="mb-1 block text-xs text-slate-500">
                    Max
                  </label>
                  <input
                    id="filter-max-price"
                    type="number"
                    min="0"
                    step="1"
                    inputMode="numeric"
                    value={form.maxPrice}
                    onChange={updateField('maxPrice')}
                    placeholder="Any"
                    className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-800 shadow-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/25"
                  />
                </div>
              </div>
              {priceError ? (
                <p role="alert" className="mt-1.5 text-xs font-medium text-red-600">
                  {priceError}
                </p>
              ) : null}
            </div>

            <div>
              <label htmlFor="filter-location" className="mb-1.5 block text-sm font-semibold text-slate-700">
                Location
              </label>
              <input
                id="filter-location"
                type="text"
                value={form.location}
                onChange={updateField('location')}
                placeholder="e.g. Kathmandu"
                className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-800 shadow-sm placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/25"
              />
            </div>

            <div className="flex flex-col gap-2 border-t border-slate-100 pt-4">
              <Button type="submit" className="w-full">
                Apply filters
              </Button>
              {hasFilters ? (
                <Button type="button" variant="ghost" onClick={clearAll} className="w-full">
                  Clear all filters
                </Button>
              ) : null}
            </div>
          </form>
        </div>

        <div className="min-w-0">
          <div className="mb-5 flex flex-col gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-slate-600" aria-live="polite">
              {status === 'ready' ? (
                <>
                  <span className="font-bold text-slate-900">{total}</span>{' '}
                  product{total === 1 ? '' : 's'} found
                </>
              ) : status === 'loading' ? (
                'Loading products…'
              ) : (
                'Unable to load products'
              )}
            </p>
            <div className="flex items-center gap-2">
              <label htmlFor="sort-products" className="shrink-0 text-xs font-semibold text-slate-500">
                Sort by
              </label>
              <select
                id="sort-products"
                value={filters.sort}
                onChange={handleSortChange}
                className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-sm font-medium text-slate-800 shadow-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/25"
              >
                {PRODUCT_SORTS.map((sort) => (
                  <option key={sort.value} value={sort.value}>
                    {sort.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {status === 'loading' ? (
            <ProductGridSkeleton count={6} className="lg:grid-cols-2 xl:grid-cols-3" />
          ) : status === 'error' ? (
            <Alert variant="error" title="We couldn't load products">
              {error?.message || 'Please try again.'}
              <div className="mt-3">
                <Button variant="secondary" size="sm" onClick={() => setReloadKey((key) => key + 1)}>
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                  Try again
                </Button>
              </div>
            </Alert>
          ) : data.items.length === 0 ? (
            <EmptyState
              icon={PackageSearch}
              title="No products match your search"
              description={
                hasFilters
                  ? 'Try a different search term or remove some filters to see more listings.'
                  : 'There are no public listings here yet. Check back soon.'
              }
              action={
                hasFilters ? (
                  <Button variant="secondary" onClick={clearAll}>
                    Clear all filters
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <>
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
                {data.items.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>
              <Pagination meta={data.meta} onPageChange={changePage} className="mt-8" />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
