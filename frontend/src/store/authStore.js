import { create } from 'zustand';
import { refreshSession } from '../lib/api';
import { getApiError } from '../lib/errors';
import { setAccessToken, subscribeSession } from '../lib/tokenManager';
import { authService } from '../services/authService';

let initializePromise = null;

export const useAuthStore = create((set, get) => ({
  user: null,
  status: 'anonymous',
  initialized: false,
  initializing: false,
  bootError: null,
  authNotice: null,

  clearSessionState: (notice = null) => {
    setAccessToken(null);
    set({
      user: null,
      status: 'anonymous',
      authNotice: notice,
    });
  },

  clearAuthNotice: () => {
    if (get().authNotice) set({ authNotice: null });
  },

  mergeUser: (patch) => {
    set((state) => (state.user ? { user: { ...state.user, ...patch } } : {}));
  },

  initialize: async (force = false) => {
    if (!force && get().initialized) return;
    if (initializePromise) return initializePromise;

    if (force) {
      set({ initialized: false, bootError: null });
    }
    set({ initializing: true, bootError: null });

    initializePromise = (async () => {
      try {
        const session = await refreshSession({ notifyOnFailure: false });
        setAccessToken(session.accessToken);
        set({
          user: session.user,
          status: 'authenticated',
          initialized: true,
          initializing: false,
          bootError: null,
        });
      } catch (error) {
        const apiError = getApiError(error);
        const isAuthFailure =
          error?.response?.status === 401 ||
          (error?.response?.status === 403 && error?.response?.data?.code === 'ACCOUNT_SUSPENDED');

        setAccessToken(null);
        set({
          user: null,
          status: 'anonymous',
          initialized: true,
          initializing: false,
          authNotice: null,
          bootError: isAuthFailure
            ? null
            : apiError.message || 'Unable to connect to the server. Please try again.',
        });
      }
    })().finally(() => {
      initializePromise = null;
    });

    return initializePromise;
  },

  login: async (credentials) => {
    const session = await authService.login(credentials);
    setAccessToken(session.accessToken);
    set({
      user: session.user,
      status: 'authenticated',
      authNotice: null,
    });
    return session.user;
  },

  logout: async () => {
    try {
      await authService.logout();
    } catch {
      // Local sign-out must succeed even when the network request fails.
    }
    setAccessToken(null);
    set({
      user: null,
      status: 'anonymous',
      authNotice: 'You have been signed out.',
    });
  },

  logoutAll: async () => {
    await authService.logoutAll();
    setAccessToken(null);
    set({
      user: null,
      status: 'anonymous',
      authNotice: 'You have been signed out of all sessions.',
    });
  },

  changePassword: async (payload) => {
    await authService.changePassword(payload);
    setAccessToken(null);
    set({
      user: null,
      status: 'anonymous',
      authNotice: 'Password changed successfully. Please sign in again with your new password.',
    });
  },

  updateProfile: async (payload) => {
    const updated = await authService.updateMe(payload);
    set((state) => ({
      user: state.user ? { ...state.user, ...updated } : updated,
    }));
    return updated;
  },
}));

subscribeSession({
  onRefreshed: (session) => {
    useAuthStore.setState((state) => ({
      user: session.user ? { ...(state.user ?? {}), ...session.user } : state.user,
      status: 'authenticated',
      bootError: null,
    }));
  },
  onExpired: (message) => {
    useAuthStore.setState({
      user: null,
      status: 'anonymous',
      authNotice:
        message || 'Your session has ended. Please sign in again.',
    });
  },
});

export default useAuthStore;
