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

function encode(value) {
  return encodeURIComponent(value);
}

export const adminService = {
  getStats() {
    return api.get('/admin/stats').then(unwrap);
  },

  // Users
  getUsers(params = {}) {
    return api.get('/admin/users', { params: compactParams(params) }).then(unwrapList);
  },

  getUser(id) {
    return api.get(`/admin/users/${encode(id)}`).then(unwrap);
  },

  updateUserStatus(id, { status, reason }) {
    return api
      .patch(`/admin/users/${encode(id)}/status`, {
        status,
        ...(reason ? { reason } : {}),
      })
      .then(unwrap);
  },

  // Salespeople
  getSalespeople(params = {}) {
    return api.get('/admin/salespeople', { params: compactParams(params) }).then(unwrapList);
  },

  getSalesperson(id) {
    return api.get(`/admin/salespeople/${encode(id)}`).then(unwrap);
  },

  approveSalesperson(id, { commissionRate } = {}) {
    return api
      .patch(`/admin/salespeople/${encode(id)}/approve`, {
        ...(commissionRate != null && commissionRate !== '' ? { commissionRate } : {}),
      })
      .then(unwrap);
  },

  rejectSalesperson(id, { reason }) {
    return api.patch(`/admin/salespeople/${encode(id)}/reject`, { reason }).then(unwrap);
  },

  suspendSalesperson(id, { reason }) {
    return api.patch(`/admin/salespeople/${encode(id)}/suspend`, { reason }).then(unwrap);
  },

  reactivateSalesperson(id) {
    return api.patch(`/admin/salespeople/${encode(id)}/reactivate`, {}).then(unwrap);
  },

  // Products
  getProducts(params = {}) {
    return api.get('/admin/products', { params: compactParams(params) }).then(unwrapList);
  },

  getProduct(id) {
    return api.get(`/admin/products/${encode(id)}`).then(unwrap);
  },

  approveProduct(id) {
    return api.patch(`/admin/products/${encode(id)}/approve`, {}).then(unwrap);
  },

  rejectProduct(id, { reason }) {
    return api.patch(`/admin/products/${encode(id)}/reject`, { reason }).then(unwrap);
  },

  hideProduct(id, { reason }) {
    return api.patch(`/admin/products/${encode(id)}/hide`, { reason }).then(unwrap);
  },

  unhideProduct(id, { reason } = {}) {
    return api
      .patch(`/admin/products/${encode(id)}/unhide`, {
        ...(reason ? { reason } : {}),
      })
      .then(unwrap);
  },

  deleteProduct(id, { reason }) {
    return api.delete(`/admin/products/${encode(id)}`, { data: { reason } }).then(unwrap);
  },

  // Categories
  getCategories() {
    return api.get('/admin/categories').then(unwrap);
  },

  createCategory(payload) {
    return api.post('/admin/categories', payload).then(unwrap);
  },

  updateCategory(id, payload) {
    return api.patch(`/admin/categories/${encode(id)}`, payload).then(unwrap);
  },

  deleteCategory(id) {
    return api.delete(`/admin/categories/${encode(id)}`).then(unwrap);
  },

  // Orders
  getOrders(params = {}) {
    return api.get('/admin/orders', { params: compactParams(params) }).then(unwrapList);
  },

  getOrder(id) {
    return api.get(`/admin/orders/${encode(id)}`).then(unwrap);
  },

  updateOrderStatus(id, { status, note }) {
    return api
      .patch(`/admin/orders/${encode(id)}/status`, {
        status,
        ...(note ? { note } : {}),
      })
      .then(unwrap);
  },

  // Refunds
  getRefunds(params = {}) {
    return api.get('/admin/refunds', { params: compactParams(params) }).then(unwrapList);
  },

  createRefund(orderId, { amount, reason }) {
    return api
      .post(`/admin/orders/${encode(orderId)}/refunds`, {
        reason,
        ...(amount != null && amount !== '' ? { amount } : {}),
      })
      .then(unwrap);
  },

  updateRefund(id, { status, note }) {
    return api
      .patch(`/admin/refunds/${encode(id)}`, {
        status,
        ...(note ? { note } : {}),
      })
      .then(unwrap);
  },

  // Reviews
  getReviews(params = {}) {
    return api.get('/admin/reviews', { params: compactParams(params) }).then(unwrapList);
  },

  moderateReview(id, { status, reason }) {
    return api
      .patch(`/admin/reviews/${encode(id)}`, {
        status,
        ...(reason ? { reason } : {}),
      })
      .then(unwrap);
  },

  // Reports
  getReports(params = {}) {
    return api.get('/admin/reports', { params: compactParams(params) }).then(unwrapList);
  },

  updateReport(id, { status, resolutionNote }) {
    return api
      .patch(`/admin/reports/${encode(id)}`, {
        status,
        ...(resolutionNote ? { resolutionNote } : {}),
      })
      .then(unwrap);
  },

  // Settings and announcements
  getSettings() {
    return api.get('/admin/settings').then(unwrap);
  },

  updateSetting(key, { value, description }) {
    return api
      .patch(`/admin/settings/${encode(key)}`, {
        value,
        ...(description ? { description } : {}),
      })
      .then(unwrap);
  },

  createAnnouncement(payload) {
    return api.post('/admin/announcements', payload).then(unwrap);
  },

  // Audit logs
  getAuditLogs(params = {}) {
    return api.get('/admin/audit-logs', { params: compactParams(params) }).then(unwrapList);
  },
};

export default adminService;
