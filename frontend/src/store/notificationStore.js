import { create } from 'zustand';
import { getApiError } from '../lib/errors';
import { customerService } from '../services/customerService';

const initialState = {
  items: [],
  meta: null,
  unreadCount: 0,
  loaded: false,
  loading: false,
  error: null,
};

let stateVersion = 0;
let loadRequest = null;

export const useNotificationStore = create((set, get) => ({
  ...initialState,

  reset: () => {
    stateVersion += 1;
    loadRequest = null;
    set({ ...initialState });
  },

  load: async ({ force = false, limit = 50 } = {}) => {
    if (get().loaded && !force) return get().items;
    if (loadRequest) return loadRequest;

    const version = stateVersion;
    set({ loading: true, error: null });
    loadRequest = customerService
      .getNotifications({ limit })
      .then(({ items, meta }) => {
        if (version !== stateVersion) return get().items;
        set({
          items,
          meta,
          unreadCount: Number(meta?.unreadCount) || 0,
          loaded: true,
          loading: false,
          error: null,
        });
        return items;
      })
      .catch((error) => {
        if (version === stateVersion) {
          set({ loading: false, error: getApiError(error) });
        }
        return null;
      })
      .finally(() => {
        if (version === stateVersion) loadRequest = null;
      });
    return loadRequest;
  },

  receive: (notification) => {
    if (!notification?.id) return;
    set((state) => {
      if (state.items.some((item) => item.id === notification.id)) return state;
      const isRead = Boolean(notification.isRead);
      return {
        items: [notification, ...state.items],
        unreadCount: isRead ? state.unreadCount : state.unreadCount + 1,
      };
    });
  },

  markRead: async (id) => {
    const existing = get().items.find((item) => item.id === id);
    if (existing?.isRead) return existing;
    const updated = await customerService.markNotificationRead(id);
    set((state) => ({
      items: state.items.map((item) =>
        item.id === id ? { ...item, ...(updated || {}), isRead: true } : item,
      ),
      unreadCount: existing && !existing.isRead ? Math.max(0, state.unreadCount - 1) : state.unreadCount,
    }));
    return updated;
  },

  markAllRead: async () => {
    await customerService.markAllNotificationsRead();
    set((state) => ({
      items: state.items.map((item) => ({
        ...item,
        isRead: true,
        readAt: item.readAt || new Date().toISOString(),
      })),
      unreadCount: 0,
    }));
  },
}));

export default useNotificationStore;
