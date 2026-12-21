import { io } from 'socket.io-client';
import { getAccessToken } from './tokenManager';

function resolveSocketUrl() {
  if (import.meta.env.VITE_SOCKET_URL) return import.meta.env.VITE_SOCKET_URL;
  const apiUrl = import.meta.env.VITE_API_URL;
  if (apiUrl && /^https?:\/\//i.test(apiUrl)) {
    try {
      return new URL(apiUrl).origin;
    } catch {
      // Fall through to the dev/prod defaults.
    }
  }
  if (import.meta.env.DEV) return `${window.location.protocol}//${window.location.hostname}:4000`;
  return window.location.origin;
}

let socket = null;
let activeUserId = null;
let connectionState = 'disconnected';
const listeners = new Map();
const stateListeners = new Set();

function setConnectionState(next) {
  if (connectionState === next) return;
  connectionState = next;
  stateListeners.forEach((listener) => {
    try {
      listener(next);
    } catch {
      // Listener failures must not break the socket lifecycle.
    }
  });
}

function dispatch(event, payload) {
  const handlers = listeners.get(event);
  if (!handlers) return;
  for (const handler of [...handlers]) {
    try {
      handler(payload);
    } catch {
      // Ignore handler failures so one bad subscriber cannot stop others.
    }
  }
}

export function getConnectionState() {
  return connectionState;
}

export function subscribeConnectionState(listener) {
  stateListeners.add(listener);
  return () => stateListeners.delete(listener);
}

export function connectRealtime(userId) {
  if (!userId) return;
  if (socket && activeUserId === userId) {
    if (!socket.connected) socket.connect();
    return;
  }
  disconnectRealtime();
  activeUserId = userId;

  socket = io(resolveSocketUrl(), {
    autoConnect: true,
    withCredentials: true,
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 8000,
    // Read the token on every (re)connect so a refreshed access token is used.
    auth: (cb) => cb({ token: getAccessToken() }),
  });

  socket.on('connect', () => {
    setConnectionState('connected');
    dispatch('realtime:connected', null);
  });
  socket.on('disconnect', () => {
    setConnectionState('reconnecting');
  });
  socket.on('connect_error', () => {
    setConnectionState('reconnecting');
  });
  socket.io.on('reconnect_attempt', () => {
    setConnectionState('reconnecting');
  });
  socket.io.on('reconnect_error', () => {
    setConnectionState('reconnecting');
  });

  for (const event of listeners.keys()) {
    socket.on(event, (payload) => dispatch(event, payload));
  }
}

export function disconnectRealtime() {
  activeUserId = null;
  if (socket) {
    socket.removeAllListeners();
    socket.io?.removeAllListeners?.();
    socket.disconnect();
    socket = null;
  }
}

export function subscribeRealtime(event, handler) {
  if (!listeners.has(event)) {
    listeners.set(event, new Set());
    if (socket) socket.on(event, (payload) => dispatch(event, payload));
  }
  listeners.get(event).add(handler);
  return () => {
    const handlers = listeners.get(event);
    if (!handlers) return;
    handlers.delete(handler);
    if (handlers.size === 0) {
      listeners.delete(event);
      if (socket) socket.off(event);
    }
  };
}

/** Resets all module state. Used by tests. */
export function resetRealtimeForTests() {
  listeners.clear();
  disconnectRealtime();
  connectionState = 'disconnected';
}

export default {
  connectRealtime,
  disconnectRealtime,
  subscribeRealtime,
  getConnectionState,
  subscribeConnectionState,
};
