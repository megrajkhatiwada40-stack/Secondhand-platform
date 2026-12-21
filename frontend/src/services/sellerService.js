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

export const sellerService = {
  // Profile
  getProfile() {
    return api.get('/seller/profile').then(unwrap);
  },

  updateProfile(payload) {
    return api.patch('/seller/profile', payload).then(unwrap);
  },

  submitProfile() {
    return api.post('/seller/profile/submit', {}).then(unwrap);
  },

  // Dashboard and earnings
  getDashboard() {
    return api.get('/seller/dashboard').then(unwrap);
  },

  getEarnings() {
    return api.get('/seller/earnings').then(unwrap);
  },

  // Products
  getProducts(params = {}) {
    return api.get('/seller/products', { params: compactParams(params) }).then(unwrapList);
  },

  getProduct(id) {
    return api.get(`/seller/products/${encodeURIComponent(id)}`).then(unwrap);
  },

  createProduct(payload) {
    return api.post('/seller/products', payload).then(unwrap);
  },

  updateProduct(id, payload) {
    return api.patch(`/seller/products/${encodeURIComponent(id)}`, payload).then(unwrap);
  },

  deleteProduct(id) {
    return api.delete(`/seller/products/${encodeURIComponent(id)}`).then(unwrap);
  },

  submitProduct(id) {
    return api.post(`/seller/products/${encodeURIComponent(id)}/submit`, {}).then(unwrap);
  },

  updateProductStock(id, { stock, availability }) {
    return api
      .patch(`/seller/products/${encodeURIComponent(id)}/stock`, {
        stock,
        ...(availability !== undefined ? { availability } : {}),
      })
      .then(unwrap);
  },

  getProductStats(id) {
    return api.get(`/seller/products/${encodeURIComponent(id)}/stats`).then(unwrap);
  },

  // Orders
  getOrders(params = {}) {
    return api.get('/seller/orders', { params: compactParams(params) }).then(unwrapList);
  },

  getOrder(id) {
    return api.get(`/seller/orders/${encodeURIComponent(id)}`).then(unwrap);
  },

  updateOrderStatus(id, { status, note }) {
    return api
      .patch(`/seller/orders/${encodeURIComponent(id)}/status`, {
        status,
        ...(note ? { note } : {}),
      })
      .then(unwrap);
  },
};

export default sellerService;
