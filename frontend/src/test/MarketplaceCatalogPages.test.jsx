import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route } from 'react-router-dom';

vi.mock('../services/marketplaceService', () => ({
  marketplaceService: {
    getCategories: vi.fn(),
    getCategory: vi.fn(),
    getProducts: vi.fn(),
    getSalesperson: vi.fn(),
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
import HomePage from '../pages/HomePage';
import CategoriesPage from '../pages/CategoriesPage';
import CategoryPage from '../pages/CategoryPage';
import SalespersonPage from '../pages/SalespersonPage';
import {
  apiError,
  categories,
  category,
  pagination,
  product,
  salesperson,
  secondProduct,
} from './marketplaceFixtures';
import { getLocation, renderAppRoutes, setAuthUser } from './testUtils';

beforeEach(() => {
  vi.clearAllMocks();
  useMarketplaceStore.getState().resetMarketplace();
  setAuthUser(null);
  marketplaceService.getCategories.mockResolvedValue(categories);
  marketplaceService.getProducts.mockResolvedValue({
    items: [product],
    meta: pagination(1, 1, 1),
  });
  marketplaceService.getSalesperson.mockResolvedValue(salesperson);
});

describe('HomePage', () => {
  it('loads catalog sections, links sellers, and searches through products URL', async () => {
    const user = userEvent.setup();
    marketplaceService.getProducts.mockImplementation(({ sort }) =>
      Promise.resolve({
        items: sort === 'newest' ? [secondProduct] : [product],
        meta: { total: 2 },
      }),
    );
    renderAppRoutes('/', [
      <Route key="home" path="/" element={<HomePage />} />,
      <Route key="products" path="/products" element={<div>Products page</div>} />,
    ]);

    expect(await screen.findByRole('heading', { name: 'Browse by category' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Featured finds' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Recently added' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Popular products' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Featured salespeople' })).toBeInTheDocument();
    expect(screen.getAllByText('iPhone 13 128GB').length).toBeGreaterThan(0);
    expect(screen.getByText('Herbal Skincare Set')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Naya Bazar Electronics & Books' }),
    ).toBeInTheDocument();

    expect(marketplaceService.getProducts).toHaveBeenCalledWith({ sort: 'rating-desc', limit: 4 });
    expect(marketplaceService.getProducts).toHaveBeenCalledWith({ sort: 'newest', limit: 4 });
    expect(marketplaceService.getProducts).toHaveBeenCalledWith({ sort: 'popular', limit: 4 });

    await user.type(screen.getByLabelText('Search products'), '  lamp  ');
    await user.click(screen.getByRole('button', { name: 'Search' }));

    expect(await screen.findByText('Products page')).toBeInTheDocument();
    expect(getLocation()).toBe('/products?q=lamp');
  });

  it('shows a global product error and recovers on retry', async () => {
    const user = userEvent.setup();
    marketplaceService.getProducts
      .mockRejectedValueOnce(new Error('Catalog down'))
      .mockRejectedValueOnce(new Error('Catalog down'))
      .mockRejectedValueOnce(new Error('Catalog down'))
      .mockResolvedValue({ items: [product], meta: { total: 1 } });
    renderAppRoutes('/', <Route path="/" element={<HomePage />} />);

    expect(await screen.findByText('Products could not be loaded')).toBeInTheDocument();
    expect(screen.getByText('Catalog down')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Browse by category' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('heading', { name: 'Featured finds' })).toBeInTheDocument();
    expect(marketplaceService.getProducts).toHaveBeenCalledTimes(6);
  });
});

describe('CategoriesPage', () => {
  it('displays departments and subcategories and links to category pages', async () => {
    const user = userEvent.setup();
    renderAppRoutes('/categories', [
      <Route key="categories" path="/categories" element={<CategoriesPage />} />,
      <Route key="category" path="/categories/:identifier" element={<div>Category destination</div>} />,
    ]);

    expect(await screen.findByRole('heading', { name: 'Shop by category' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Departments' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Subcategories' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Phones' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Furniture' })).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: 'Phones' }));

    expect(await screen.findByText('Category destination')).toBeInTheDocument();
    expect(getLocation()).toBe('/categories/phones');
  });

  it('shows category load errors and supports retry', async () => {
    const user = userEvent.setup();
    marketplaceService.getCategories
      .mockRejectedValueOnce(new Error('Category service down'))
      .mockResolvedValueOnce(categories);
    renderAppRoutes('/categories', <Route path="/categories" element={<CategoriesPage />} />);

    expect(await screen.findByText('Categories could not be loaded')).toBeInTheDocument();
    expect(screen.getByText('Category service down')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('heading', { name: 'Departments' })).toBeInTheDocument();
    expect(marketplaceService.getCategories).toHaveBeenCalledTimes(2);
  });
});

describe('CategoryPage', () => {
  function renderCategory(initialEntry = '/categories/electronics') {
    return renderAppRoutes(initialEntry, [
      <Route key="category" path="/categories/:identifier" element={<CategoryPage />} />,
      <Route key="products" path="/products" element={<div>Products destination</div>} />,
    ]);
  }

  it('loads the category, shows recursive listing counts, and locks its product listing', async () => {
    marketplaceService.getCategory.mockResolvedValue(category);
    renderCategory();

    expect(await screen.findByRole('heading', { name: 'Electronics' })).toBeInTheDocument();
    expect(screen.getByText('6 listings')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Phones (3)' })).toHaveAttribute('href', '/categories/phones');
    expect(screen.getByRole('link', { name: 'Laptops (2)' })).toHaveAttribute('href', '/categories/laptops');
    expect(await screen.findByRole('heading', { name: 'iPhone 13 128GB' })).toBeInTheDocument();

    expect(marketplaceService.getCategory).toHaveBeenCalledWith('electronics');
    expect(marketplaceService.getCategories).not.toHaveBeenCalled();
    expect(marketplaceService.getProducts).toHaveBeenCalledWith({
      category: 'electronics',
      sort: 'newest',
      page: 1,
      limit: 12,
    });
  });

  it('renders a not-found state without loading products', async () => {
    marketplaceService.getCategory.mockRejectedValueOnce(apiError(404, 'Category not found'));
    renderCategory('/categories/deleted-category');

    expect(await screen.findByText('This category is not available')).toBeInTheDocument();
    expect(marketplaceService.getProducts).not.toHaveBeenCalled();
  });

  it('shows a network error and retries the category request', async () => {
    const user = userEvent.setup();
    marketplaceService.getCategory
      .mockRejectedValueOnce(new Error('Category request failed'))
      .mockResolvedValueOnce(category);
    renderCategory();

    expect(await screen.findByText("We couldn't load this category")).toBeInTheDocument();
    expect(screen.getByText('Category request failed')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('heading', { name: 'Electronics' })).toBeInTheDocument();
    expect(marketplaceService.getCategory).toHaveBeenCalledTimes(2);
  });
});

describe('SalespersonPage', () => {
  function renderSeller(initialEntry = '/salespeople/seller-1') {
    return renderAppRoutes(initialEntry, [
      <Route key="seller" path="/salespeople/:id" element={<SalespersonPage />} />,
      <Route key="products" path="/products" element={<div>Products destination</div>} />,
    ]);
  }

  it('renders the public profile, paginates listings, and exposes contact action', async () => {
    const user = userEvent.setup();
    marketplaceService.getProducts.mockResolvedValue({
      items: [product],
      meta: pagination(1, 2, 15),
    });
    renderSeller();

    expect(
      await screen.findByRole('heading', { name: 'Naya Bazar Electronics & Books' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Verified seller')).toBeInTheDocument();
    expect(screen.getAllByText('Kathmandu').length).toBeGreaterThan(0);
    expect(screen.getByText(/Selling on Hamro Naya Bazar since January 2024/)).toBeInTheDocument();
    expect(screen.getByText('4.7')).toBeInTheDocument();
    expect(screen.getByText('customer reviews')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Message seller' })).toBeInTheDocument();
    expect(
      await screen.findByRole('heading', { name: 'iPhone 13 128GB' }),
    ).toBeInTheDocument();
    expect(await screen.findByText('15 listings')).toBeInTheDocument();

    expect(marketplaceService.getProducts).toHaveBeenCalledWith({
      sellerId: 'seller-1',
      sort: 'newest',
      page: 1,
      limit: 12,
    });

    await user.click(screen.getByRole('button', { name: 'Next page' }));
    await waitFor(() =>
      expect(marketplaceService.getProducts).toHaveBeenLastCalledWith({
        sellerId: 'seller-1',
        sort: 'newest',
        page: 2,
        limit: 12,
      }),
    );
  });

  it('renders a not-found state for unavailable sellers', async () => {
    marketplaceService.getSalesperson.mockRejectedValueOnce(apiError(404, 'Salesperson not found'));
    renderSeller('/salespeople/unknown');

    expect(await screen.findByText('This seller is not available')).toBeInTheDocument();
    expect(marketplaceService.getProducts).not.toHaveBeenCalled();
  });

  it('retries a failed seller profile request', async () => {
    const user = userEvent.setup();
    marketplaceService.getSalesperson
      .mockRejectedValueOnce(new Error('Seller profile unavailable'))
      .mockResolvedValueOnce(salesperson);
    renderSeller();

    expect(await screen.findByText("We couldn't load this seller")).toBeInTheDocument();
    expect(screen.getByText('Seller profile unavailable')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    expect(
      await screen.findByRole('heading', { name: 'Naya Bazar Electronics & Books' }),
    ).toBeInTheDocument();
    expect(marketplaceService.getSalesperson).toHaveBeenCalledTimes(2);
  });

  it('retries a failed listings request without reloading the profile', async () => {
    const user = userEvent.setup();
    marketplaceService.getProducts
      .mockRejectedValueOnce(new Error('Listings service unavailable'))
      .mockResolvedValueOnce({ items: [product], meta: pagination(1, 1, 1) });
    renderSeller();

    expect(await screen.findByText('Listings could not be loaded')).toBeInTheDocument();
    expect(screen.getByText('Listings service unavailable')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('heading', { name: 'iPhone 13 128GB' })).toBeInTheDocument();
    expect(marketplaceService.getProducts).toHaveBeenCalledTimes(2);
    expect(marketplaceService.getSalesperson).toHaveBeenCalledTimes(1);
  });
});
