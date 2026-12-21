import api from '../lib/api';

function unwrap(response) {
  return response.data?.data;
}

function unwrapList(response) {
  return {
    items: response.data?.data ?? [],
    meta: response.data?.meta ?? {},
  };
}

function compactParams(params = {}) {
  return Object.fromEntries(
    Object.entries(params).filter(([, value]) => value !== '' && value != null),
  );
}

export const marketplaceService = {
  getCategories() {
    return api.get('/categories').then(unwrap);
  },

  getCategory(identifier) {
    return api.get(`/categories/${encodeURIComponent(identifier)}`).then(unwrap);
  },

  getProducts(params = {}) {
    return api.get('/products', { params: compactParams(params) }).then(unwrapList);
  },

  getProduct(id) {
    return api.get(`/products/${encodeURIComponent(id)}`).then(unwrap);
  },

  getProductReviews(id, params = {}) {
    return api
      .get(`/products/${encodeURIComponent(id)}/reviews`, { params: compactParams(params) })
      .then((response) => ({
        items: response.data?.data ?? [],
        meta: response.data?.meta ?? {},
        summary: response.data?.summary ?? {},
      }));
  },

  getSalesperson(id) {
    return api.get(`/salespeople/${encodeURIComponent(id)}`).then(unwrap);
  },

  getWishlist() {
    return api.get('/wishlist').then(unwrap);
  },

  addWishlistItem(productId) {
    return api.post('/wishlist/items', { productId }).then(unwrap);
  },

  removeWishlistItem(productId) {
    return api.delete(`/wishlist/items/${encodeURIComponent(productId)}`).then(unwrap);
  },

  getCart() {
    return api.get('/cart').then(unwrap);
  },

  addCartItem(productId, quantity = 1) {
    return api.post('/cart/items', { productId, quantity }).then(unwrap);
  },

  updateCartItem(itemId, quantity) {
    return api.patch(`/cart/items/${encodeURIComponent(itemId)}`, { quantity }).then(unwrap);
  },

  removeCartItem(itemId) {
    return api.delete(`/cart/items/${encodeURIComponent(itemId)}`).then(unwrap);
  },

  clearCart() {
    return api.delete('/cart').then(unwrap);
  },

  startConversation({ sellerId, productId }) {
    return api
      .post('/conversations', productId ? { sellerId, productId } : { sellerId })
      .then(unwrap);
  },

  sendMessage(conversationId, body) {
    return api
      .post(`/conversations/${encodeURIComponent(conversationId)}/messages`, { body })
      .then(unwrap);
  },

  createReport({ targetType, targetId, reason, description }) {
    return api
      .post('/reports', {
        targetType,
        targetId,
        reason,
        ...(description ? { description } : {}),
      })
      .then(unwrap);
  },
};

export default marketplaceService;
