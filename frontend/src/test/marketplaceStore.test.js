import { beforeEach, describe, expect, it, vi } from 'vitest';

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
import { cart, emptyCart, wishlistItem } from './marketplaceFixtures';

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

beforeEach(() => {
  vi.clearAllMocks();
  useMarketplaceStore.getState().resetMarketplace();
});

describe('marketplaceStore wishlist', () => {
  it('deduplicates concurrent loads, caches results, and supports forced refreshes', async () => {
    const first = deferred();
    marketplaceService.getWishlist
      .mockReturnValueOnce(first.promise)
      .mockResolvedValueOnce({ items: [] });

    const requestA = useMarketplaceStore.getState().loadWishlist();
    const requestB = useMarketplaceStore.getState().loadWishlist();
    expect(marketplaceService.getWishlist).toHaveBeenCalledTimes(1);
    expect(useMarketplaceStore.getState().wishlistLoading).toBe(true);

    first.resolve({ items: [wishlistItem] });
    await Promise.all([requestA, requestB]);

    expect(useMarketplaceStore.getState().wishlistItems).toEqual([wishlistItem]);
    expect(useMarketplaceStore.getState().wishlistProductIds).toEqual(['product-1']);
    expect(useMarketplaceStore.getState().wishlistLoaded).toBe(true);

    await useMarketplaceStore.getState().loadWishlist();
    expect(marketplaceService.getWishlist).toHaveBeenCalledTimes(1);

    await useMarketplaceStore.getState().loadWishlist({ force: true });
    expect(marketplaceService.getWishlist).toHaveBeenCalledTimes(2);
    expect(useMarketplaceStore.getState().wishlistItems).toEqual([]);
  });

  it('ignores a stale response that resolves after marketplace reset', async () => {
    const pending = deferred();
    marketplaceService.getWishlist.mockReturnValueOnce(pending.promise);

    const request = useMarketplaceStore.getState().loadWishlist();
    useMarketplaceStore.getState().resetMarketplace();
    pending.resolve({ items: [wishlistItem] });
    await request;

    expect(useMarketplaceStore.getState().wishlistItems).toEqual([]);
    expect(useMarketplaceStore.getState().wishlistLoaded).toBe(false);
  });

  it('stores load errors and recovers on a later load', async () => {
    marketplaceService.getWishlist
      .mockRejectedValueOnce(new Error('Wishlist unavailable'))
      .mockResolvedValueOnce({ items: [wishlistItem] });

    await useMarketplaceStore.getState().loadWishlist();
    expect(useMarketplaceStore.getState().wishlistError).toMatchObject({
      message: 'Wishlist unavailable',
    });
    expect(useMarketplaceStore.getState().wishlistLoading).toBe(false);

    await useMarketplaceStore.getState().loadWishlist();
    expect(useMarketplaceStore.getState().wishlistError).toBeNull();
    expect(useMarketplaceStore.getState().wishlistItems).toEqual([wishlistItem]);
  });

  it('updates wishlist state after add and remove mutations', async () => {
    useMarketplaceStore.getState().applyWishlist({ items: [wishlistItem] });
    marketplaceService.removeWishlistItem.mockResolvedValue({ removed: true });

    await useMarketplaceStore.getState().removeFromWishlist('product-1');
    expect(marketplaceService.removeWishlistItem).toHaveBeenCalledWith('product-1');
    expect(useMarketplaceStore.getState().wishlistItems).toEqual([]);
    expect(useMarketplaceStore.getState().wishlistProductIds).toEqual([]);

    marketplaceService.addWishlistItem.mockResolvedValue({ wishlist: { items: [wishlistItem] } });
    await useMarketplaceStore.getState().addToWishlist('product-1');
    expect(marketplaceService.addWishlistItem).toHaveBeenCalledWith('product-1');
    expect(useMarketplaceStore.getState().wishlistProductIds).toEqual(['product-1']);
  });
});

describe('marketplaceStore cart', () => {
  it('loads the cart, records errors, and refreshes when forced', async () => {
    marketplaceService.getCart
      .mockRejectedValueOnce(new Error('Cart unavailable'))
      .mockResolvedValueOnce(cart)
      .mockResolvedValueOnce(emptyCart);

    await useMarketplaceStore.getState().loadCart();
    expect(useMarketplaceStore.getState().cartError).toMatchObject({
      message: 'Cart unavailable',
    });
    expect(useMarketplaceStore.getState().cartLoaded).toBe(false);

    await useMarketplaceStore.getState().loadCart();
    expect(useMarketplaceStore.getState().cart).toEqual(cart);
    expect(useMarketplaceStore.getState().cartLoaded).toBe(true);
    expect(useMarketplaceStore.getState().cartError).toBeNull();

    await useMarketplaceStore.getState().loadCart();
    expect(marketplaceService.getCart).toHaveBeenCalledTimes(2);

    await useMarketplaceStore.getState().loadCart({ force: true });
    expect(marketplaceService.getCart).toHaveBeenCalledTimes(3);
    expect(useMarketplaceStore.getState().cart).toEqual(emptyCart);
  });

  it('updates state after add, update, remove, and clear mutations', async () => {
    marketplaceService.addCartItem.mockResolvedValue(cart);
    marketplaceService.updateCartItem.mockResolvedValue({ ...cart, updated: true });
    marketplaceService.removeCartItem.mockResolvedValue({ ...cart, removed: true });
    marketplaceService.clearCart.mockResolvedValue(emptyCart);

    await useMarketplaceStore.getState().addToCart('product-1', 2);
    expect(marketplaceService.addCartItem).toHaveBeenCalledWith('product-1', 2);
    expect(useMarketplaceStore.getState().cart).toEqual(cart);
    expect(useMarketplaceStore.getState().cartLoaded).toBe(true);

    await useMarketplaceStore.getState().updateCartItem('cart-item-1', 3);
    expect(useMarketplaceStore.getState().cart.updated).toBe(true);

    await useMarketplaceStore.getState().removeCartItem('cart-item-2');
    expect(useMarketplaceStore.getState().cart.removed).toBe(true);

    await useMarketplaceStore.getState().clearCart();
    expect(useMarketplaceStore.getState().cart).toEqual(emptyCart);
  });

  it('ignores cart mutation responses that resolve after reset', async () => {
    const pending = deferred();
    marketplaceService.addCartItem.mockReturnValueOnce(pending.promise);

    const request = useMarketplaceStore.getState().addToCart('product-1', 1);
    useMarketplaceStore.getState().resetMarketplace();
    pending.resolve(cart);
    await request;

    expect(useMarketplaceStore.getState().cart).toBeNull();
    expect(useMarketplaceStore.getState().cartLoaded).toBe(false);
  });
});
