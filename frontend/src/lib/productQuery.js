import { CONDITION_VALUES, SORT_VALUES } from './marketplace';

export const DEFAULT_PAGE_SIZE = 12;

function first(value) {
  if (Array.isArray(value)) return value[0] ?? '';
  return value ?? '';
}

function positiveInteger(value, fallback) {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function optionalNumber(value) {
  const raw = String(first(value)).trim();
  if (!raw) return '';
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed >= 0 ? String(parsed) : '';
}

export function readProductQuery(searchParams) {
  const condition = first(searchParams.get('condition'));
  const sort = first(searchParams.get('sort'));
  const limit = positiveInteger(first(searchParams.get('limit')), DEFAULT_PAGE_SIZE);

  return {
    q: String(first(searchParams.get('q'))).trim(),
    category: String(first(searchParams.get('category'))).trim(),
    condition: CONDITION_VALUES.includes(condition) ? condition : '',
    minPrice: optionalNumber(searchParams.get('minPrice')),
    maxPrice: optionalNumber(searchParams.get('maxPrice')),
    location: String(first(searchParams.get('location'))).trim(),
    sort: SORT_VALUES.includes(sort) ? sort : 'newest',
    page: positiveInteger(first(searchParams.get('page')), 1),
    limit: Math.min(limit, 100),
  };
}

export function productFiltersToSearchParams(filters) {
  const params = new URLSearchParams();
  if (filters.q) params.set('q', filters.q);
  if (filters.category) params.set('category', filters.category);
  if (filters.condition) params.set('condition', filters.condition);
  if (filters.minPrice !== '' && filters.minPrice != null) params.set('minPrice', String(filters.minPrice));
  if (filters.maxPrice !== '' && filters.maxPrice != null) params.set('maxPrice', String(filters.maxPrice));
  if (filters.location) params.set('location', filters.location);
  if (filters.sort && filters.sort !== 'newest') params.set('sort', filters.sort);
  if (Number(filters.page) > 1) params.set('page', String(filters.page));
  if (Number(filters.limit) && Number(filters.limit) !== DEFAULT_PAGE_SIZE) {
    params.set('limit', String(filters.limit));
  }
  return params;
}

export function productFiltersToApiParams(filters) {
  const params = {
    sort: filters.sort || 'newest',
    page: positiveInteger(filters.page, 1),
    limit: Math.min(positiveInteger(filters.limit, DEFAULT_PAGE_SIZE), 100),
  };
  if (filters.q) params.q = filters.q;
  if (filters.category) params.category = filters.category;
  if (filters.condition) params.condition = filters.condition;
  if (filters.minPrice !== '' && filters.minPrice != null) params.minPrice = Number(filters.minPrice);
  if (filters.maxPrice !== '' && filters.maxPrice != null) params.maxPrice = Number(filters.maxPrice);
  if (filters.location) params.location = filters.location;
  return params;
}

export function countActiveProductFilters(filters, { includeCategory = true } = {}) {
  let count = 0;
  if (filters.q) count += 1;
  if (includeCategory && filters.category) count += 1;
  if (filters.condition) count += 1;
  if (filters.minPrice !== '' && filters.minPrice != null) count += 1;
  if (filters.maxPrice !== '' && filters.maxPrice != null) count += 1;
  if (filters.location) count += 1;
  return count;
}

export function isProductFilterActive(filters, { includeCategory = true } = {}) {
  return countActiveProductFilters(filters, { includeCategory }) > 0;
}
