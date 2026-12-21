let accessToken = null;
const listeners = new Set();

export function getAccessToken() {
  return accessToken;
}

export function setAccessToken(token) {
  accessToken = token || null;
}

export function subscribeSession(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function notifySessionRefreshed(session) {
  for (const listener of listeners) {
    listener.onRefreshed?.(session);
  }
}

export function notifySessionExpired(message) {
  for (const listener of listeners) {
    listener.onExpired?.(message);
  }
}
