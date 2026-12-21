import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route } from 'react-router-dom';

vi.mock('../services/marketplaceService', () => ({
  marketplaceService: {
    getProducts: vi.fn(),
    getCategories: vi.fn(),
    getWishlist: vi.fn(),
    addWishlistItem: vi.fn(),
    removeWishlistItem: vi.fn(),
    getCart: vi.fn(),
    addCartItem: vi.fn(),
    updateCartItem: vi.fn(),
    removeCartItem: vi.fn(),
    clearCart: vi.fn(),
  },
}));

import { marketplaceService } from '../services/marketplaceService';
import { useMarketplaceStore } from '../store/marketplaceStore';
import ProductListing from '../components/marketplace/ProductListing';
import {
  categories,
  outOfStockProduct,
  pagination,
  product,
} from './marketplaceFixtures';
import { getLocation, getLocationParams, renderAppRoutes, setAuthUser } from './testUtils';

function renderListing({ initialEntry = '/products', ...props } = {}) {
  return renderAppRoutes(
    initialEntry,
    <Route path="/products" element={<ProductListing {...props} />} />,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  useMarketplaceStore.getState().resetMarketplace();
  setAuthUser(null);
  marketplaceService.getCategories.mockResolvedValue(categories);
  marketplaceService.getProducts.mockResolvedValue({
    items: [product, outOfStockProduct],
    meta: pagination(1, 1, 2),
  });
});

describe('ProductListing', () => {
  it('loads products from URL query parameters and renders availability states', async () => {
    renderListing({
      initialEntry:
        '/products?q=iphone&category=electronics&condition=GOOD&minPrice=1000&maxPrice=70000&location=Kathmandu&sort=price-asc&page=2',
    });

    expect(await screen.findByRole('heading', { name: 'iPhone 13 128GB' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Canon EOS 200D Camera' })).toBeInTheDocument();
    expect(screen.getByText('Unavailable')).toBeInTheDocument();
    expect(document.querySelector('[aria-live="polite"]')).toHaveTextContent('2 products found');

    expect(marketplaceService.getProducts).toHaveBeenCalledWith({
      q: 'iphone',
      category: 'electronics',
      condition: 'GOOD',
      minPrice: 1000,
      maxPrice: 70000,
      location: 'Kathmandu',
      sort: 'price-asc',
      page: 2,
      limit: 12,
    });
    expect(marketplaceService.getCategories).toHaveBeenCalledTimes(1);
  });

  it('applies filter changes through the URL, resets the page, and includes nested category options', async () => {
    const user = userEvent.setup();
    renderListing({ initialEntry: '/products?page=3&sort=price-desc' });

    await screen.findByRole('heading', { name: 'iPhone 13 128GB' });
    const categorySelect = screen.getByLabelText('Category');
    expect(within(categorySelect).getByRole('option', { name: /Phones/ })).toBeInTheDocument();

    await user.type(screen.getByLabelText('Search products'), 'iphone');
    await user.selectOptions(categorySelect, 'electronics');
    await user.click(screen.getByRole('radio', { name: 'Good' }));
    await user.type(screen.getByLabelText('Min'), '1000');
    await user.type(screen.getByLabelText('Max'), '50000');
    await user.type(screen.getByLabelText('Location'), 'Kathmandu');
    await user.click(screen.getByRole('button', { name: 'Apply filters' }));

    await waitFor(() => {
      const params = getLocationParams();
      expect(getLocation().startsWith('/products')).toBe(true);
      expect(params.get('q')).toBe('iphone');
      expect(params.get('category')).toBe('electronics');
      expect(params.get('condition')).toBe('GOOD');
      expect(params.get('minPrice')).toBe('1000');
      expect(params.get('maxPrice')).toBe('50000');
      expect(params.get('location')).toBe('Kathmandu');
      expect(params.get('sort')).toBe('price-desc');
      expect(params.get('page')).toBeNull();
    });

    await waitFor(() =>
      expect(marketplaceService.getProducts).toHaveBeenLastCalledWith({
        q: 'iphone',
        category: 'electronics',
        condition: 'GOOD',
        minPrice: 1000,
        maxPrice: 50000,
        location: 'Kathmandu',
        sort: 'price-desc',
        page: 1,
        limit: 12,
      }),
    );
  });

  it('rejects an inverted price range without changing the URL or refetching', async () => {
    const user = userEvent.setup();
    renderListing({ initialEntry: '/products?page=2' });

    await screen.findByRole('heading', { name: 'iPhone 13 128GB' });
    expect(marketplaceService.getProducts).toHaveBeenCalledTimes(1);

    await user.type(screen.getByLabelText('Min'), '5000');
    await user.type(screen.getByLabelText('Max'), '1000');
    await user.click(screen.getByRole('button', { name: 'Apply filters' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Minimum price cannot be greater than maximum price.',
    );
    expect(getLocation()).toBe('/products?page=2');
    expect(marketplaceService.getProducts).toHaveBeenCalledTimes(1);
  });

  it('changes sort order in the URL and resets pagination', async () => {
    const user = userEvent.setup();
    renderListing({ initialEntry: '/products?page=2' });
    await screen.findByRole('heading', { name: 'iPhone 13 128GB' });

    await user.selectOptions(screen.getByLabelText('Sort by'), 'price-asc');

    await waitFor(() => {
      expect(getLocationParams().get('sort')).toBe('price-asc');
      expect(getLocationParams().get('page')).toBeNull();
    });
    await waitFor(() =>
      expect(marketplaceService.getProducts).toHaveBeenLastCalledWith({
        sort: 'price-asc',
        page: 1,
        limit: 12,
      }),
    );
  });

  it('advances pagination via URL state', async () => {
    const user = userEvent.setup();
    marketplaceService.getProducts.mockResolvedValue({
      items: [product, outOfStockProduct],
      meta: pagination(1, 3, 30),
    });
    renderListing();

    await screen.findByRole('heading', { name: 'iPhone 13 128GB' });
    const nextButton = screen.getByRole('button', { name: 'Next page' });
    expect(nextButton).toBeEnabled();
    await user.click(nextButton);

    await waitFor(() => {
      expect(getLocationParams().get('page')).toBe('2');
    });
    await waitFor(() =>
      expect(marketplaceService.getProducts).toHaveBeenLastCalledWith({
        sort: 'newest',
        page: 2,
        limit: 12,
      }),
    );
  });

  it('shows an empty state and clears all filters through the URL', async () => {
    const user = userEvent.setup();
    marketplaceService.getProducts.mockResolvedValue({
      items: [],
      meta: pagination(1, 0, 0),
    });
    renderListing({ initialEntry: '/products?q=zzz&condition=GOOD' });

    expect(await screen.findByText('No products match your search')).toBeInTheDocument();
    const clearButtons = screen.getAllByRole('button', { name: 'Clear all filters' });
    await user.click(clearButtons[0]);

    await waitFor(() => {
      expect(getLocation()).toBe('/products');
    });
    await waitFor(() =>
      expect(marketplaceService.getProducts).toHaveBeenLastCalledWith({
        sort: 'newest',
        page: 1,
        limit: 12,
      }),
    );
  });

  it('shows load errors with a working retry action', async () => {
    const user = userEvent.setup();
    marketplaceService.getProducts
      .mockRejectedValueOnce(new Error('Network failed'))
      .mockResolvedValueOnce({
        items: [product],
        meta: pagination(1, 1, 1),
      });
    renderListing();

    expect(await screen.findByText("We couldn't load products")).toBeInTheDocument();
    expect(screen.getByText('Network failed')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('heading', { name: 'iPhone 13 128GB' })).toBeInTheDocument();
    expect(marketplaceService.getProducts).toHaveBeenCalledTimes(2);
  });

  it('locks the listing to a fixed category and hides the category filter', async () => {
    renderListing({
      initialEntry: '/products?category=fashion&sort=popular',
      fixedCategory: 'electronics',
      includeCategoryFilter: false,
    });

    await screen.findByRole('heading', { name: 'iPhone 13 128GB' });
    expect(screen.queryByLabelText('Category')).not.toBeInTheDocument();
    expect(marketplaceService.getCategories).not.toHaveBeenCalled();
    expect(marketplaceService.getProducts).toHaveBeenCalledWith({
      category: 'electronics',
      sort: 'popular',
      page: 1,
      limit: 12,
    });
  });
});
