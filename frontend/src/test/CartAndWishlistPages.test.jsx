import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route } from 'react-router-dom';

vi.mock('../services/marketplaceService', () => ({
  marketplaceService: {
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
import CartPage from '../pages/CartPage';
import WishlistPage from '../pages/WishlistPage';
import {
  cart,
  emptyCart,
  unavailableWishlistItem,
  wishlistItem,
} from './marketplaceFixtures';
import { customerUser, renderAppRoutes, setAuthUser } from './testUtils';

function renderCart() {
  return renderAppRoutes('/cart', [
    <Route key="cart" path="/cart" element={<CartPage />} />,
    <Route key="products" path="/products" element={<div>Products destination</div>} />,
  ]);
}

function renderWishlist() {
  return renderAppRoutes('/wishlist', [
    <Route key="wishlist" path="/wishlist" element={<WishlistPage />} />,
    <Route key="products" path="/products" element={<div>Products destination</div>} />,
  ]);
}

beforeEach(() => {
  vi.clearAllMocks();
  useMarketplaceStore.getState().resetMarketplace();
  setAuthUser(customerUser);
  marketplaceService.getCart.mockResolvedValue(cart);
  marketplaceService.getWishlist.mockResolvedValue({
    id: 'wishlist-1',
    items: [wishlistItem, unavailableWishlistItem],
  });
  marketplaceService.removeWishlistItem.mockResolvedValue({ removed: true });
});

describe('CartPage', () => {
  it('groups items by seller and displays server totals, stock issues, and disabled unavailable controls', async () => {
    renderCart();

    expect(await screen.findByRole('heading', { level: 1, name: 'Your cart' })).toBeInTheDocument();
    expect(screen.getByText('6 items from 2 sellers')).toBeInTheDocument();

    const firstSeller = screen.getByRole('region', {
      name: 'Items from Naya Bazar Electronics & Books',
    });
    expect(within(firstSeller).getByText('iPhone 13 128GB')).toBeInTheDocument();
    expect(within(firstSeller).getByText('Herbal Skincare Set')).toBeInTheDocument();
    expect(within(firstSeller).getByRole('alert')).toHaveTextContent('Only 2 unit(s) available');
    expect(
      within(firstSeller).getByRole('button', { name: 'Increase quantity for Herbal Skincare Set' }),
    ).toBeDisabled();
    expect(
      within(firstSeller).getByRole('button', { name: 'Decrease quantity for Herbal Skincare Set' }),
    ).toBeEnabled();
    expect(
      within(firstSeller).getByRole('button', { name: 'Remove Herbal Skincare Set from cart' }),
    ).toBeEnabled();

    const secondSeller = screen.getByRole('region', {
      name: 'Items from Pokhara Books & Sports',
    });
    expect(within(secondSeller).getByText('Secondhand Novel')).toBeInTheDocument();

    const summary = screen.getByRole('heading', { name: 'Order summary' }).closest('aside');
    expect(within(summary).getByText('NPR 124,900')).toBeInTheDocument();
    expect(within(summary).getByText('NPR 100')).toBeInTheDocument();
    expect(within(summary).getByText('NPR 125,000')).toBeInTheDocument();
    expect(within(summary).getByText(/1 item is unavailable and excluded from the total/)).toBeInTheDocument();

    expect(marketplaceService.getCart).toHaveBeenCalledTimes(1);
  });

  it('updates item quantities and removes items from the server-backed cart', async () => {
    const user = userEvent.setup();
    const updatedCart = {
      ...cart,
      items: cart.items.map((item) =>
        item.id === 'cart-item-1' ? { ...item, quantity: 3, lineTotal: 186000 } : item,
      ),
      summary: { ...cart.summary, itemCount: 7, subtotal: 186900, estimatedTotal: 187000 },
    };
    const cartWithoutHerbal = {
      ...updatedCart,
      items: updatedCart.items.filter((item) => item.id !== 'cart-item-2'),
      summary: {
        ...updatedCart.summary,
        itemCount: 4,
        lineItemCount: 2,
        availableLineCount: 2,
        unavailableCount: 0,
        subtotal: 186900,
      },
    };
    marketplaceService.updateCartItem.mockResolvedValue(updatedCart);
    marketplaceService.removeCartItem.mockResolvedValue(cartWithoutHerbal);
    renderCart();
    await screen.findByRole('heading', { level: 1, name: 'Your cart' });

    const firstSeller = screen.getByRole('region', {
      name: 'Items from Naya Bazar Electronics & Books',
    });
    await user.click(
      within(firstSeller).getByRole('button', { name: 'Increase quantity for iPhone 13 128GB' }),
    );

    await waitFor(() =>
      expect(marketplaceService.updateCartItem).toHaveBeenCalledWith('cart-item-1', 3),
    );
    await waitFor(() =>
      expect(
        within(firstSeller).getByLabelText('Quantity for iPhone 13 128GB'),
      ).toHaveTextContent('3'),
    );

    await user.click(
      within(firstSeller).getByRole('button', { name: 'Remove Herbal Skincare Set from cart' }),
    );

    await waitFor(() =>
      expect(marketplaceService.removeCartItem).toHaveBeenCalledWith('cart-item-2'),
    );
    expect(await screen.findByText('Herbal Skincare Set removed from your cart.')).toBeInTheDocument();
    await waitFor(() =>
      expect(within(firstSeller).queryByText('Herbal Skincare Set')).not.toBeInTheDocument(),
    );
  });

  it('shows a toast and preserves the cart when a quantity update fails', async () => {
    const user = userEvent.setup();
    marketplaceService.updateCartItem.mockRejectedValueOnce({
      response: { status: 422, data: { message: 'Stock changed on the server' } },
    });
    renderCart();
    await screen.findByRole('heading', { level: 1, name: 'Your cart' });

    const firstSeller = screen.getByRole('region', {
      name: 'Items from Naya Bazar Electronics & Books',
    });
    await user.click(
      within(firstSeller).getByRole('button', { name: 'Increase quantity for iPhone 13 128GB' }),
    );

    expect(await screen.findByText('Stock changed on the server')).toBeInTheDocument();
    expect(
      within(firstSeller).getByLabelText('Quantity for iPhone 13 128GB'),
    ).toHaveTextContent('2');
  });

  it('asks for confirmation before clearing the entire cart', async () => {
    const user = userEvent.setup();
    marketplaceService.clearCart.mockResolvedValue(emptyCart);
    renderCart();
    await screen.findByRole('heading', { level: 1, name: 'Your cart' });

    await user.click(screen.getByRole('button', { name: 'Clear cart' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('heading', { name: 'Clear your cart?' })).toBeInTheDocument();
    expect(marketplaceService.clearCart).not.toHaveBeenCalled();

    await user.click(within(dialog).getByRole('button', { name: 'Clear cart' }));

    await waitFor(() => expect(marketplaceService.clearCart).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('Your cart is empty')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(await screen.findByText('Your cart is now empty.')).toBeInTheDocument();
  });

  it('shows an empty cart state', async () => {
    marketplaceService.getCart.mockResolvedValue(emptyCart);
    renderCart();

    expect(await screen.findByText('Your cart is empty')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Start shopping' })).toHaveAttribute('href', '/products');
  });

  it('shows cart load errors and retries with a forced refresh', async () => {
    const user = userEvent.setup();
    marketplaceService.getCart
      .mockRejectedValueOnce(new Error('Cart service down'))
      .mockResolvedValueOnce(cart);
    renderCart();

    expect(await screen.findByText("We couldn't load your cart")).toBeInTheDocument();
    expect(screen.getByText('Cart service down')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Your cart' })).toBeInTheDocument();
    expect(screen.getByText('iPhone 13 128GB')).toBeInTheDocument();
    expect(marketplaceService.getCart).toHaveBeenCalledTimes(2);
  });
});

describe('WishlistPage', () => {
  it('renders available and unavailable saved products and supports add-to-cart and removal', async () => {
    const user = userEvent.setup();
    marketplaceService.addCartItem.mockResolvedValue(cart);
    renderWishlist();

    expect(
      await screen.findByRole('heading', { level: 1, name: /Your wishlist/ }),
    ).toBeInTheDocument();

    const availableArticle = (
      await screen.findByRole('heading', { level: 2, name: 'iPhone 13 128GB' })
    ).closest('article');
    expect(within(availableArticle).getByText('3 units available')).toBeInTheDocument();
    expect(within(availableArticle).getByRole('button', { name: 'Add to cart' })).toBeInTheDocument();

    const unavailableArticle = screen
      .getByRole('heading', { level: 2, name: 'Canon EOS 200D Camera' })
      .closest('article');
    expect(within(unavailableArticle).getByText('Unavailable')).toBeInTheDocument();
    expect(
      within(unavailableArticle).getByText(/This item is no longer available to purchase/),
    ).toBeInTheDocument();
    expect(
      within(unavailableArticle).queryByRole('button', { name: 'Add to cart' }),
    ).not.toBeInTheDocument();

    await user.click(within(availableArticle).getByRole('button', { name: 'Add to cart' }));
    await waitFor(() =>
      expect(marketplaceService.addCartItem).toHaveBeenCalledWith('product-1', 1),
    );
    expect(await screen.findByText('iPhone 13 128GB added to your cart.')).toBeInTheDocument();

    await user.click(
      within(unavailableArticle).getByRole('button', {
        name: 'Remove Canon EOS 200D Camera from wishlist',
      }),
    );
    await waitFor(() =>
      expect(marketplaceService.removeWishlistItem).toHaveBeenCalledWith('product-2'),
    );
    await waitFor(() =>
      expect(
        screen.queryByRole('heading', { level: 2, name: 'Canon EOS 200D Camera' }),
      ).not.toBeInTheDocument(),
    );
    expect(
      await screen.findByText('Canon EOS 200D Camera removed from your wishlist.'),
    ).toBeInTheDocument();
  });

  it('shows an empty wishlist state', async () => {
    marketplaceService.getWishlist.mockResolvedValue({ id: 'wishlist-1', items: [] });
    renderWishlist();

    expect(await screen.findByText('Your wishlist is empty')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Explore products' })).toHaveAttribute(
      'href',
      '/products',
    );
  });

  it('shows wishlist load errors and retries with a forced refresh', async () => {
    const user = userEvent.setup();
    marketplaceService.getWishlist
      .mockRejectedValueOnce(new Error('Wishlist service down'))
      .mockResolvedValueOnce({ id: 'wishlist-1', items: [wishlistItem] });
    renderWishlist();

    expect(await screen.findByText("We couldn't load your wishlist")).toBeInTheDocument();
    expect(screen.getByText('Wishlist service down')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    expect(
      await screen.findByRole('heading', { level: 2, name: 'iPhone 13 128GB' }),
    ).toBeInTheDocument();
    expect(marketplaceService.getWishlist).toHaveBeenCalledTimes(2);
  });
});
