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

export const customerService = {
  getPublicSettings() {
    return api.get('/settings/public').then(unwrap);
  },

  // Addresses
  getAddresses() {
    return api.get('/users/me/addresses').then(unwrap);
  },

  createAddress(payload) {
    return api.post('/users/me/addresses', payload).then(unwrap);
  },

  updateAddress(id, payload) {
    return api.patch(`/users/me/addresses/${encodeURIComponent(id)}`, payload).then(unwrap);
  },

  deleteAddress(id) {
    return api.delete(`/users/me/addresses/${encodeURIComponent(id)}`).then(unwrap);
  },

  // Checkout
  submitCheckout({ addressId, paymentMethod, notes, idempotencyKey }) {
    return api
      .post(
        '/cart/checkout',
        {
          addressId,
          paymentMethod,
          ...(notes ? { notes } : {}),
          idempotencyKey,
        },
        { headers: { 'Idempotency-Key': idempotencyKey } },
      )
      .then(unwrap);
  },

  // Orders
  getOrders(params = {}) {
    return api.get('/orders', { params: compactParams(params) }).then(unwrapList);
  },

  getOrder(id) {
    return api.get(`/orders/${encodeURIComponent(id)}`).then(unwrap);
  },

  cancelOrder(id, reason) {
    return api
      .post(`/orders/${encodeURIComponent(id)}/cancel`, reason ? { reason } : {})
      .then(unwrap);
  },

  confirmOrderDelivery(id) {
    return api.post(`/orders/${encodeURIComponent(id)}/confirm-delivery`, {}).then(unwrap);
  },

  requestOrderReturn(id, reason) {
    return api.post(`/orders/${encodeURIComponent(id)}/return`, { reason }).then(unwrap);
  },

  disputeOrder(id, reason) {
    return api.post(`/orders/${encodeURIComponent(id)}/dispute`, { reason }).then(unwrap);
  },

  // Payments
  initiateOnlinePayment(orderId) {
    return api.post(`/orders/${encodeURIComponent(orderId)}/payments/online`, {}).then(unwrap);
  },

  getOrderPayments(orderId) {
    return api.get(`/orders/${encodeURIComponent(orderId)}/payments`).then(unwrap);
  },

  // Reviews
  createReview(payload) {
    return api.post('/reviews', payload).then(unwrap);
  },

  // Messaging
  getConversations(params = {}) {
    return api.get('/conversations', { params: compactParams(params) }).then(unwrapList);
  },

  getConversation(id) {
    return api.get(`/conversations/${encodeURIComponent(id)}`).then(unwrap);
  },

  getMessages(conversationId, params = {}) {
    return api
      .get(`/conversations/${encodeURIComponent(conversationId)}/messages`, {
        params: compactParams(params),
      })
      .then(unwrapList);
  },

  sendMessage(conversationId, body) {
    return api
      .post(`/conversations/${encodeURIComponent(conversationId)}/messages`, { body })
      .then(unwrap);
  },

  markConversationRead(conversationId) {
    return api
      .patch(`/conversations/${encodeURIComponent(conversationId)}/read`, {})
      .then(unwrap);
  },

  // Notifications
  getNotifications(params = {}) {
    return api.get('/notifications', { params: compactParams(params) }).then(unwrapList);
  },

  markNotificationRead(id) {
    return api.patch(`/notifications/${encodeURIComponent(id)}/read`, {}).then(unwrap);
  },

  markAllNotificationsRead() {
    return api.patch('/notifications/read-all', {}).then(unwrap);
  },
};

export default customerService;
