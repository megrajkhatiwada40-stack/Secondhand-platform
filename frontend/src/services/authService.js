import api from '../lib/api';

function unwrap(response) {
  return response.data?.data;
}

export const authService = {
  registerCustomer(payload) {
    return api
      .post('/auth/register', payload, { skipAuthRefresh: true })
      .then(unwrap);
  },

  registerSalesperson(payload) {
    return api
      .post('/auth/register/salesperson', payload, { skipAuthRefresh: true })
      .then(unwrap);
  },

  login(payload) {
    return api.post('/auth/login', payload, { skipAuthRefresh: true }).then(unwrap);
  },

  logout() {
    return api.post('/auth/logout', {}, { skipAuthRefresh: true }).then(unwrap);
  },

  logoutAll() {
    return api.post('/auth/logout-all', {}).then(unwrap);
  },

  getMe() {
    return api.get('/auth/me').then(unwrap);
  },

  updateMe(payload) {
    return api.patch('/auth/me', payload).then(unwrap);
  },

  changePassword(payload) {
    return api.patch('/auth/me/password', payload).then(unwrap);
  },
};

export default authService;
