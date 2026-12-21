import axios from 'axios';
import {
  getAccessToken,
  setAccessToken,
  notifySessionExpired,
  notifySessionRefreshed,
} from './tokenManager';

export const API_BASE_URL = import.meta.env.VITE_API_URL || '/api/v1';

const baseConfig = {
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  },
  timeout: 20000,
};

export const api = axios.create(baseConfig);
export const refreshClient = axios.create(baseConfig);

let refreshPromise = null;

export async function refreshSession({ notifyOnFailure = true } = {}) {
  if (!refreshPromise) {
    refreshPromise = refreshClient
      .post('/auth/refresh', {})
      .then((response) => {
        const session = response.data?.data;
        if (!session?.accessToken || !session?.user) {
          throw new Error('The server returned an incomplete session. Please sign in again.');
        }
        setAccessToken(session.accessToken);
        notifySessionRefreshed(session);
        return session;
      })
      .catch((error) => {
        const status = error?.response?.status;
        const code = error?.response?.data?.code;
        if (notifyOnFailure && (status === 401 || (status === 403 && code === 'ACCOUNT_SUSPENDED'))) {
          setAccessToken(null);
          notifySessionExpired(
            error.response?.data?.message || 'Your session has ended. Please sign in again.',
          );
        }
        throw error;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

api.interceptors.request.use((config) => {
  const token = getAccessToken();
  if (token && !config.headers?.Authorization) {
    config.headers = config.headers ?? {};
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error?.config;
    const status = error?.response?.status;
    const code = error?.response?.data?.code;

    if (!original) throw error;

    if (status === 403 && code === 'ACCOUNT_SUSPENDED' && !original.skipAuthRefresh) {
      setAccessToken(null);
      notifySessionExpired(
        error.response?.data?.message || 'Your account has been suspended. Please contact support.',
      );
      throw error;
    }

    const isAuthEndpoint =
      original.url?.includes('/auth/refresh') || original.url?.includes('/auth/login');

    if (status !== 401 || original._retry || original.skipAuthRefresh || isAuthEndpoint) {
      throw error;
    }

    original._retry = true;
    const session = await refreshSession();
    original.headers = original.headers ?? {};
    original.headers.Authorization = `Bearer ${session.accessToken}`;
    return api.request(original);
  },
);

export default api;
