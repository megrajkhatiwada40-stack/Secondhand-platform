import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route } from 'react-router-dom';

vi.mock('../services/marketplaceService', () => ({
  marketplaceService: {
    getProduct: vi.fn(),
    getProducts: vi.fn(),
    getProductReviews: vi.fn(),
    getWishlist: vi.fn(),
    addWishlistItem: vi.fn(),
    removeWishlistItem: vi.fn(),
    getCart: vi.fn(),
    addCartItem: vi.fn(),
    updateCartItem: vi.fn(),
    removeCartItem: vi.fn(),
    clearCart: vi.fn(),
    startConversation: vi.fn(),
    sendMessage: vi.fn(),
    createReport: vi.fn(),
  },
}));

import { marketplaceService } from '../services/marketplaceService';
import { useMarketplaceStore } from '../store/marketplaceStore';
import ProductDetailPage from '../pages/ProductDetailPage';
import {
  apiError,
  cart,
  outOfStockProduct,
  pagination,
  product,
  review,
  secondProduct,
  unavailableProduct,
} from './marketplaceFixtures';
import { customerUser, renderAppRoutes, setAuthUser } from './testUtils';

const reviewResponse = {
  items: [review],
  summary: { averageRating: 4.5, totalReviews: 6 },
  meta: pagination(1, 2, 6, 5),
};

function renderDetail(initialEntry = '/products/product-1') {
  return renderAppRoutes(initialEntry, [
    <Route key="detail" path="/products/:id" element={<ProductDetailPage />} />,
    <Route key="products" path="/products" element={<div>Products destination</div>} />,
  ]);
}

beforeEach(() => {
  vi.clearAllMocks();
  useMarketplaceStore.getState().resetMarketplace();
  setAuthUser(customerUser);
  marketplaceService.getProduct.mockResolvedValue(product);
  marketplaceService.getProducts.mockResolvedValue({
    items: [product, secondProduct],
    meta: pagination(1, 1, 2),
  });
  marketplaceService.getProductReviews.mockResolvedValue(reviewResponse);
  marketplaceService.addCartItem.mockResolvedValue(cart);
});

describe('ProductDetailPage', () => {
  it('renders product details, gallery, seller, reviews, and related products', async () => {
    const user = userEvent.setup();
    renderDetail();

    expect(await screen.findByRole('heading', { level: 1, name: 'iPhone 13 128GB' })).toBeInTheDocument();
    expect(screen.getByText('NPR 62,000')).toBeInTheDocument();
    expect(screen.getByText('NPR 85,000')).toBeInTheDocument();
    expect(screen.getByText('27% off')).toBeInTheDocument();
    expect(screen.getByText('Only 3 left')).toBeInTheDocument();
    expect(screen.getAllByText('Good').length).toBeGreaterThan(0);
    expect(screen.getByText('128GB')).toBeInTheDocument();
    expect(
      screen.getByText('Pre-owned iPhone 13 in good condition with minor signs of use on the frame.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Approved seller')).toBeInTheDocument();
    const sellerLinks = screen.getAllByRole('link', { name: 'Naya Bazar Electronics & Books' });
    expect(sellerLinks.length).toBeGreaterThan(0);
    sellerLinks.forEach((link) => {
      expect(link).toHaveAttribute('href', '/salespeople/seller-1');
    });

    expect(screen.getByAltText('iPhone front')).toBeInTheDocument();
    expect(screen.queryByAltText('iPhone back')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next image' }));
    expect(screen.getByAltText('iPhone back')).toBeInTheDocument();

    expect(marketplaceService.getProduct).toHaveBeenCalledWith('product-1');
    expect(marketplaceService.getProductReviews).toHaveBeenCalledWith('product-1', {
      page: 1,
      limit: 5,
    });
    expect(marketplaceService.getProducts).toHaveBeenCalledWith({
      category: 'electronics',
      sort: 'popular',
      page: 1,
      limit: 5,
    });

    const reviewsSection = screen.getByRole('heading', { name: 'Customer reviews' }).closest('section');
    expect(within(reviewsSection).getAllByText('4.5').length).toBeGreaterThan(0);
    expect(within(reviewsSection).getByText('6 reviews')).toBeInTheDocument();
    expect(within(reviewsSection).getByText('Aarav Sharma')).toBeInTheDocument();
    expect(within(reviewsSection).getByText('Verified buyer')).toBeInTheDocument();
    expect(
      within(reviewsSection).getByText('Excellent condition and fast handover.'),
    ).toBeInTheDocument();

    expect(screen.getByRole('heading', { name: 'More in Electronics' })).toBeInTheDocument();
    expect(screen.getByText('Herbal Skincare Set')).toBeInTheDocument();
  });

  it('pages approved reviews and fetches the next review page', async () => {
    const user = userEvent.setup();
    renderDetail();
    await screen.findByRole('heading', { level: 1, name: 'iPhone 13 128GB' });

    const reviewsNav = await screen.findByRole('navigation', { name: 'Review pagination' });
    await user.click(within(reviewsNav).getByRole('button', { name: 'Next page' }));

    await waitFor(() =>
      expect(marketplaceService.getProductReviews).toHaveBeenLastCalledWith('product-1', {
        page: 2,
        limit: 5,
      }),
    );
  });

  it('adds the selected quantity to the cart and confirms with a toast', async () => {
    const user = userEvent.setup();
    renderDetail();
    await screen.findByRole('heading', { level: 1, name: 'iPhone 13 128GB' });

    await user.click(screen.getByRole('button', { name: 'Increase quantity' }));
    await user.click(screen.getByRole('button', { name: 'Add to cart' }));

    await waitFor(() =>
      expect(marketplaceService.addCartItem).toHaveBeenCalledWith('product-1', 2),
    );
    expect(await screen.findByText('iPhone 13 128GB added to your cart.')).toBeInTheDocument();
  });

  it.each([
    {
      name: 'unavailable listing',
      fixture: unavailableProduct,
      badge: 'Unavailable',
      message: 'The seller has marked this listing as currently unavailable.',
      wishlistDisabled: true,
    },
    {
      name: 'out-of-stock listing',
      fixture: outOfStockProduct,
      badge: 'Out of stock',
      message: 'This item is out of stock right now.',
      wishlistDisabled: false,
    },
  ])(
    'disables purchasing for an $name while keeping wishlist rules accurate',
    async ({ fixture, badge, message, wishlistDisabled }) => {
      marketplaceService.getProduct.mockResolvedValue(fixture);
      renderDetail();

      expect(
        await screen.findByRole('heading', { level: 1, name: fixture.title }),
      ).toBeInTheDocument();
      expect(screen.getByText(badge)).toBeInTheDocument();
      expect(screen.getByText(message)).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Add to cart' })).not.toBeInTheDocument();

      const wishlistButton = screen.getByRole('button', { name: 'Add to wishlist' });
      if (wishlistDisabled) {
        expect(wishlistButton).toHaveAttribute('aria-disabled', 'true');
      } else {
        expect(wishlistButton).not.toHaveAttribute('aria-disabled', 'true');
      }
    },
  );

  it('hides buyer purchase and contact actions on the seller’s own listing', async () => {
    setAuthUser({
      id: 'seller-1',
      fullName: 'Sita Maharjan',
      email: 'seller@example.com',
      role: 'SALESPERSON',
      status: 'ACTIVE',
    });
    renderDetail();

    expect(await screen.findByText('This is your listing')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add to cart' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Message seller' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Report listing' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Visit your storefront' })).toHaveAttribute(
      'href',
      '/salespeople/seller-1',
    );
  });

  it('shows a not-found state for a missing product without loading reviews or related items', async () => {
    marketplaceService.getProduct.mockRejectedValueOnce(apiError(404, 'Product not found'));
    renderDetail('/products/missing');

    expect(await screen.findByText('This product is no longer available')).toBeInTheDocument();
    expect(marketplaceService.getProducts).not.toHaveBeenCalled();
    expect(marketplaceService.getProductReviews).not.toHaveBeenCalled();
  });

  it('shows a load error and retries the product request', async () => {
    const user = userEvent.setup();
    marketplaceService.getProduct
      .mockRejectedValueOnce(new Error('Product service down'))
      .mockResolvedValueOnce(product);
    renderDetail();

    expect(await screen.findByText("We couldn't load this product")).toBeInTheDocument();
    expect(screen.getByText('Product service down')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    expect(
      await screen.findByRole('heading', { level: 1, name: 'iPhone 13 128GB' }),
    ).toBeInTheDocument();
    expect(marketplaceService.getProduct).toHaveBeenCalledTimes(2);
  });

  it('retries a failed reviews request independently', async () => {
    const user = userEvent.setup();
    marketplaceService.getProductReviews
      .mockRejectedValueOnce(new Error('Reviews failed'))
      .mockResolvedValueOnce(reviewResponse);
    renderDetail();
    await screen.findByRole('heading', { level: 1, name: 'iPhone 13 128GB' });

    expect(await screen.findByText("We couldn't load reviews")).toBeInTheDocument();
    expect(screen.getByText('Reviews failed')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    expect(
      await screen.findByText('Excellent condition and fast handover.'),
    ).toBeInTheDocument();
    expect(marketplaceService.getProductReviews).toHaveBeenCalledTimes(2);
  });

  it('explains when reviews are restricted for a non-public listing', async () => {
    marketplaceService.getProductReviews.mockRejectedValueOnce(apiError(404, 'Product not found'));
    renderDetail();
    await screen.findByRole('heading', { level: 1, name: 'iPhone 13 128GB' });

    expect(
      await screen.findByText('Reviews are not available for this listing'),
    ).toBeInTheDocument();
    expect(screen.queryByText("We couldn't load reviews")).not.toBeInTheDocument();
  });

  it('retries failed related products independently', async () => {
    const user = userEvent.setup();
    marketplaceService.getProducts
      .mockRejectedValueOnce(new Error('Related failed'))
      .mockResolvedValueOnce({ items: [product, secondProduct], meta: pagination(1, 1, 2) });
    renderDetail();
    await screen.findByRole('heading', { level: 1, name: 'iPhone 13 128GB' });

    expect(await screen.findByText('Related products could not be loaded')).toBeInTheDocument();
    expect(screen.getByText('Related failed')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByText('Herbal Skincare Set')).toBeInTheDocument();
    expect(marketplaceService.getProducts).toHaveBeenCalledTimes(2);
  });

  it('sends a product conversation message with backend conversation shape', async () => {
    const user = userEvent.setup();
    marketplaceService.startConversation.mockResolvedValue({
      conversation: { id: 'conversation-1' },
      created: false,
    });
    marketplaceService.sendMessage.mockResolvedValue({ id: 'message-1' });
    renderDetail();
    await screen.findByRole('heading', { level: 1, name: 'iPhone 13 128GB' });

    await user.click(screen.getByRole('button', { name: 'Message seller' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('heading', { name: 'Message Naya Bazar Electronics & Books' })).toBeInTheDocument();

    const textarea = within(dialog).getByLabelText('Your message');
    expect(textarea).toHaveValue(
      'Hi, I\'m interested in "iPhone 13 128GB". Is it still available?',
    );
    await user.clear(textarea);
    await user.type(textarea, 'Is the battery original?');
    await user.click(within(dialog).getByRole('button', { name: 'Send message' }));

    await waitFor(() =>
      expect(marketplaceService.startConversation).toHaveBeenCalledWith({
        sellerId: 'seller-1',
        productId: 'product-1',
      }),
    );
    await waitFor(() =>
      expect(marketplaceService.sendMessage).toHaveBeenCalledWith(
        'conversation-1',
        'Is the battery original?',
      ),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(
      await screen.findByText('Message sent to Naya Bazar Electronics & Books.'),
    ).toBeInTheDocument();
  });

  it('validates and submits a listing report', async () => {
    const user = userEvent.setup();
    marketplaceService.createReport.mockResolvedValue({ id: 'report-1' });
    renderDetail();
    await screen.findByRole('heading', { level: 1, name: 'iPhone 13 128GB' });

    await user.click(screen.getByRole('button', { name: 'Report listing' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('heading', { name: 'Report this listing' })).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Submit report' }));
    expect(await within(dialog).findByText('Choose a reason for your report.')).toBeInTheDocument();
    expect(marketplaceService.createReport).not.toHaveBeenCalled();

    await user.selectOptions(within(dialog).getByLabelText('Reason'), 'Misleading or inaccurate listing');
    await user.type(within(dialog).getByLabelText(/Details/), 'Photos do not match the item.');
    await user.click(within(dialog).getByRole('button', { name: 'Submit report' }));

    await waitFor(() =>
      expect(marketplaceService.createReport).toHaveBeenCalledWith({
        targetType: 'PRODUCT',
        targetId: 'product-1',
        reason: 'Misleading or inaccurate listing',
        description: 'Photos do not match the item.',
      }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(
      await screen.findByText('Report submitted. Our moderation team will review this listing.'),
    ).toBeInTheDocument();
  });
});
