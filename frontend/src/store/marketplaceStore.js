import { create } from 'zustand';
import { getApiError } from '../lib/errors';
import { marketplaceService } from '../services/marketplaceService';

const initialState = {
  wishlistItems: [],
  wishlistProductIds: [],
  wishlistLoaded: false,
  wishlistLoading: false,
  wishlistError: null,
  cart: null,
  cartLoaded: false,
  cartLoading: false,
  cartError: null,
};

let wishlistRequest = null;
let cartRequest = null;
let stateVersion = 0;

export const useMarketplaceStore = create((set, get) => ({
  ...initialState,

  resetMarketplace: () => {
    stateVersion += 1;
    wishlistRequest = null;
    cartRequest = null;
    set({ ...initialState });
  },

  applyWishlist: (wishlist) => {
    const items = Array.isArray(wishlist?.items) ? wishlist.items : [];
    set({
      wishlistItems: items,
      wishlistProductIds: items.map((item) => item.productId),
      wishlistLoaded: true,
      wishlistLoading: false,
      wishlistError: null,
    });
  },

  loadWishlist: async ({ force = false } = {}) => {
    if (get().wishlistLoaded && !force) return get().wishlistItems;
    if (wishlistRequest) return wishlistRequest;

    const version = stateVersion;
    set({ wishlistLoading: true, wishlistError: null });
    wishlistRequest = marketplaceService
      .getWishlist()
      .then((wishlist) => {
        if (version !== stateVersion) return get().wishlistItems;
        get().applyWishlist(wishlist);
        return get().wishlistItems;
      })
      .catch((error) => {
        if (version !== stateVersion) return null;
        set({
          wishlistLoading: false,
          wishlistError: getApiError(error),
        });
        return null;
      })
      .finally(() => {
        if (version === stateVersion) wishlistRequest = null;
      });
    return wishlistRequest;
  },

  addToWishlist: async (productId) => {
    const version = stateVersion;
    const result = await marketplaceService.addWishlistItem(productId);
    if (version !== stateVersion) return result;
    if (result?.wishlist) {
      get().applyWishlist(result.wishlist);
    } else {
      set((state) => {
        const productIds = state.wishlistProductIds.includes(productId)
          ? state.wishlistProductIds
          : [...state.wishlistProductIds, productId];
        return { wishlistProductIds: productIds, wishlistLoaded: true };
      });
    }
    return result;
  },

  removeFromWishlist: async (productId) => {
    const version = stateVersion;
    const result = await marketplaceService.removeWishlistItem(productId);
    if (version !== stateVersion) return result;
    set((state) => ({
      wishlistItems: state.wishlistItems.filter((item) => item.productId !== productId),
      wishlistProductIds: state.wishlistProductIds.filter((id) => id !== productId),
      wishlistError: null,
    }));
    return result;
  },

  loadCart: async ({ force = false } = {}) => {
    if (get().cartLoaded && !force) return get().cart;
    if (cartRequest) return cartRequest;

    const version = stateVersion;
    set({ cartLoading: true, cartError: null });
    cartRequest = marketplaceService
      .getCart()
      .then((cart) => {
        if (version !== stateVersion) return get().cart;
        set({ cart, cartLoaded: true, cartLoading: false, cartError: null });
        return cart;
      })
      .catch((error) => {
        if (version !== stateVersion) return null;
        set({ cartLoading: false, cartError: getApiError(error) });
        return null;
      })
      .finally(() => {
        if (version === stateVersion) cartRequest = null;
      });
    return cartRequest;
  },

  addToCart: async (productId, quantity = 1) => {
    const version = stateVersion;
    const cart = await marketplaceService.addCartItem(productId, quantity);
    if (version === stateVersion) {
      set({ cart, cartLoaded: true, cartError: null });
    }
    return cart;
  },

  updateCartItem: async (itemId, quantity) => {
    const version = stateVersion;
    const cart = await marketplaceService.updateCartItem(itemId, quantity);
    if (version === stateVersion) {
      set({ cart, cartLoaded: true, cartError: null });
    }
    return cart;
  },

  removeCartItem: async (itemId) => {
    const version = stateVersion;
    const cart = await marketplaceService.removeCartItem(itemId);
    if (version === stateVersion) {
      set({ cart, cartLoaded: true, cartError: null });
    }
    return cart;
  },

  clearCart: async () => {
    const version = stateVersion;
    const cart = await marketplaceService.clearCart();
    if (version === stateVersion) {
      set({ cart, cartLoaded: true, cartError: null });
    }
    return cart;
  },
}));

export default useMarketplaceStore;
