import { describe, expect, it } from 'vitest';
import {
  getCategoryListingCount,
  getDiscountPercent,
  getPrimaryImage,
  isProductPurchasable,
  isProductWishlistable,
} from '../lib/marketplace';
import {
  countActiveProductFilters,
  productFiltersToApiParams,
  productFiltersToSearchParams,
  readProductQuery,
} from '../lib/productQuery';

describe('marketplace helpers', () => {
  it('computes discount only when the original price is higher', () => {
    expect(getDiscountPercent(62000, 85000)).toBe(27);
    expect(getDiscountPercent(1000, 1000)).toBe(0);
    expect(getDiscountPercent(1000, 900)).toBe(0);
    expect(getDiscountPercent(1000, null)).toBe(0);
  });

  it('separates purchasable from wishlistable stock states', () => {
    const inStock = { availability: true, stock: 2, status: 'APPROVED', isHidden: false };
    expect(isProductPurchasable(inStock)).toBe(true);
    expect(isProductWishlistable(inStock)).toBe(true);
    expect(isProductPurchasable({ ...inStock, stock: 0 })).toBe(false);
    expect(isProductWishlistable({ ...inStock, stock: 0 })).toBe(true);
    expect(isProductPurchasable({ ...inStock, availability: false })).toBe(false);
    expect(isProductWishlistable({ ...inStock, availability: false })).toBe(false);
    expect(isProductWishlistable({ ...inStock, deletedAt: '2026-01-01' })).toBe(false);
  });

  it('recursively totals category listings', () => {
    expect(
      getCategoryListingCount({
        productCount: 2,
        children: [{ productCount: 3, children: [{ productCount: 4 }] }, { productCount: 1 }],
      }),
    ).toBe(10);
    expect(getCategoryListingCount(null)).toBe(0);
  });

  it('prefers the primary image and falls back to the first image', () => {
    expect(getPrimaryImage({ images: [{ id: 'a' }, { id: 'b', isPrimary: true }] }).id).toBe('b');
    expect(getPrimaryImage({ images: [{ id: 'a' }, { id: 'b' }] }).id).toBe('a');
    expect(getPrimaryImage({})).toBeNull();
  });
});

describe('productQuery helpers', () => {
  it('parses valid params, normalizes invalid values, and caps limits', () => {
    expect(
      readProductQuery(
        new URLSearchParams(
          'q=+iphone+&category=electronics&condition=BAD&minPrice=-5&maxPrice=50000&location=Kathmandu&sort=price-asc&page=-2&limit=500',
        ),
      ),
    ).toEqual({
      q: 'iphone',
      category: 'electronics',
      condition: '',
      minPrice: '',
      maxPrice: '50000',
      location: 'Kathmandu',
      sort: 'price-asc',
      page: 1,
      limit: 100,
    });
  });

  it('omits default values when serializing URL and converts price filters to numbers for API', () => {
    const filters = {
      q: 'lamp',
      category: '',
      condition: 'GOOD',
      minPrice: '1000',
      maxPrice: '5000',
      location: '',
      sort: 'newest',
      page: 1,
      limit: 12,
    };
    expect(productFiltersToSearchParams(filters).toString()).toBe(
      'q=lamp&condition=GOOD&minPrice=1000&maxPrice=5000',
    );
    expect(productFiltersToApiParams({ ...filters, page: '2', limit: '24' })).toEqual({
      sort: 'newest',
      page: 2,
      limit: 24,
      q: 'lamp',
      condition: 'GOOD',
      minPrice: 1000,
      maxPrice: 5000,
    });
  });

  it('counts active filters and can exclude a locked category', () => {
    const filters = { q: 'lamp', category: 'home', condition: 'GOOD', minPrice: '10', maxPrice: '', location: 'Pokhara', sort: 'popular' };
    expect(countActiveProductFilters(filters)).toBe(5);
    expect(countActiveProductFilters(filters, { includeCategory: false })).toBe(4);
  });
});
