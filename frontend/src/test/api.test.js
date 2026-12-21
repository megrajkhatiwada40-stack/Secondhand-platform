import { afterEach, describe, expect, it, vi } from 'vitest';
import api, { refreshClient, refreshSession } from '../lib/api';
import {
  getAccessToken,
  setAccessToken,
  subscribeSession,
} from '../lib/tokenManager';

const originalApiAdapter = api.defaults.adapter;
const originalRefreshAdapter = refreshClient.defaults.adapter;

function ok(config, data, status = 200) {
  return { data, status, statusText: 'OK', headers: {}, config };
}

function requestError(config, status, data) {
  const error = new Error(data?.message || 'Request failed');
  error.isAxiosError = true;
  error.config = config;
  error.response = {
    data,
    status,
    statusText: status === 401 ? 'Unauthorized' : 'Error',
    headers: {},
    config,
  };
  error.toJSON = () => ({});
  return error;
}

const refreshedUser = {
  id: 'user-1',
  email: 'user@example.com',
  fullName: 'Test User',
  role: 'USER',
  status: 'ACTIVE',
};

let unsubscribers = [];

function trackSession() {
  const events = [];
  const unsubscribe = subscribeSession({
    onRefreshed: (session) => events.push({ type: 'refreshed', session }),
    onExpired: (message) => events.push({ type: 'expired', message }),
  });
  unsubscribers.push(unsubscribe);
  return events;
}

afterEach(() => {
  unsubscribers.forEach((unsubscribe) => unsubscribe());
  unsubscribers = [];
  setAccessToken(null);
  api.defaults.adapter = originalApiAdapter;
  refreshClient.defaults.adapter = originalRefreshAdapter;
});

describe('API client authentication handling', () => {
  it('refreshes an expired access token and retries the original request', async () => {
    setAccessToken('expired-token');
    const events = trackSession();
    const seenAuthorization = [];
    let refreshCalls = 0;

    refreshClient.defaults.adapter = async (config) => {
      refreshCalls += 1;
      expect(config.url).toBe('/auth/refresh');
      return ok(config, {
        success: true,
        data: {
          accessToken: 'new-token',
          refreshToken: 'new-refresh',
          tokenType: 'Bearer',
          user: refreshedUser,
        },
      });
    };

    api.defaults.adapter = async (config) => {
      seenAuthorization.push(config.headers.Authorization);
      if (config.headers.Authorization !== 'Bearer new-token') {
        throw requestError(config, 401, {
          success: false,
          code: 'TOKEN_EXPIRED',
          message: 'Token has expired',
        });
      }
      return ok(config, { success: true, data: { id: refreshedUser.id } });
    };

    const response = await api.get('/auth/me');

    expect(response.data).toEqual({ success: true, data: { id: refreshedUser.id } });
    expect(refreshCalls).toBe(1);
    expect(seenAuthorization).toEqual(['Bearer expired-token', 'Bearer new-token']);
    expect(getAccessToken()).toBe('new-token');
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      type: 'refreshed',
      session: { accessToken: 'new-token', user: refreshedUser },
    });
  });

  it('uses a single refresh request for concurrent 401 responses', async () => {
    setAccessToken('expired-token');
    let refreshCalls = 0;
    let refreshConfig = null;
    let releaseRefresh = null;

    refreshClient.defaults.adapter = (config) => {
      refreshCalls += 1;
      refreshConfig = config;
      return new Promise((resolve) => {
        releaseRefresh = () =>
          resolve(
            ok(config, {
              success: true,
              data: { accessToken: 'new-token', refreshToken: 'r2', user: refreshedUser },
            }),
          );
      });
    };

    api.defaults.adapter = async (config) => {
      if (config.headers.Authorization === 'Bearer new-token') {
        return ok(config, { success: true, data: { path: config.url } });
      }
      throw requestError(config, 401, {
        success: false,
        code: 'TOKEN_EXPIRED',
        message: 'Token has expired',
      });
    };

    const first = api.get('/cart');
    const second = api.get('/wishlist');

    await vi.waitFor(() => expect(refreshCalls).toBe(1));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(refreshConfig.url).toBe('/auth/refresh');
    releaseRefresh();

    const [firstResponse, secondResponse] = await Promise.all([first, second]);
    expect(refreshCalls).toBe(1);
    expect(firstResponse.data.data).toEqual({ path: '/cart' });
    expect(secondResponse.data.data).toEqual({ path: '/wishlist' });
  });

  it('clears the session and notifies listeners when refresh is rejected', async () => {
    setAccessToken('expired-token');
    const events = trackSession();
    let refreshCalls = 0;

    refreshClient.defaults.adapter = async (config) => {
      refreshCalls += 1;
      throw requestError(config, 401, {
        success: false,
        code: 'REFRESH_TOKEN_EXPIRED',
        message: 'Refresh token has expired',
      });
    };

    api.defaults.adapter = async (config) => {
      throw requestError(config, 401, {
        success: false,
        code: 'TOKEN_EXPIRED',
        message: 'Token has expired',
      });
    };

    await expect(api.get('/auth/me')).rejects.toMatchObject({
      response: { status: 401, data: { code: 'REFRESH_TOKEN_EXPIRED' } },
    });

    expect(refreshCalls).toBe(1);
    expect(getAccessToken()).toBeNull();
    expect(events).toEqual([{ type: 'expired', message: 'Refresh token has expired' }]);
  });

  it('keeps the local token when refresh fails because of a network error', async () => {
    setAccessToken('still-valid-locally');
    const events = trackSession();

    refreshClient.defaults.adapter = async () => {
      throw new Error('Network Error');
    };
    api.defaults.adapter = async (config) => {
      throw requestError(config, 401, {
        success: false,
        code: 'TOKEN_EXPIRED',
        message: 'Token has expired',
      });
    };

    await expect(api.get('/auth/me')).rejects.toThrow('Network Error');

    expect(getAccessToken()).toBe('still-valid-locally');
    expect(events).toEqual([]);
  });

  it('does not retry authentication requests marked to skip refresh', async () => {
    setAccessToken('stale-token');
    let refreshCalls = 0;

    refreshClient.defaults.adapter = async (config) => {
      refreshCalls += 1;
      return ok(config, { success: true, data: {} });
    };
    api.defaults.adapter = async (config) => {
      expect(config.headers.Authorization).toBe('Bearer stale-token');
      throw requestError(config, 401, {
        success: false,
        code: 'INVALID_CREDENTIALS',
        message: 'Invalid email or password',
      });
    };

    await expect(
      api.post('/auth/login', { email: 'user@example.com', password: 'wrong' }, { skipAuthRefresh: true }),
    ).rejects.toMatchObject({ response: { status: 401 } });

    expect(refreshCalls).toBe(0);
    expect(getAccessToken()).toBe('stale-token');
  });

  it('clears the session when an authenticated request reports a suspended account', async () => {
    setAccessToken('some-token');
    const events = trackSession();
    let refreshCalls = 0;

    refreshClient.defaults.adapter = async (config) => {
      refreshCalls += 1;
      return ok(config, { success: true, data: {} });
    };
    api.defaults.adapter = async (config) => {
      throw requestError(config, 403, {
        success: false,
        code: 'ACCOUNT_SUSPENDED',
        message: 'Your account has been suspended. Please contact support.',
      });
    };

    await expect(api.get('/auth/me')).rejects.toMatchObject({ response: { status: 403 } });

    expect(refreshCalls).toBe(0);
    expect(getAccessToken()).toBeNull();
    expect(events).toEqual([
      {
        type: 'expired',
        message: 'Your account has been suspended. Please contact support.',
      },
    ]);
  });

  it('can suppress the expired-session notification during silent bootstrap refresh', async () => {
    const events = trackSession();
    refreshClient.defaults.adapter = async (config) => {
      throw requestError(config, 401, {
        success: false,
        code: 'MISSING_REFRESH_TOKEN',
        message: 'Refresh token is required',
      });
    };

    await expect(refreshSession({ notifyOnFailure: false })).rejects.toMatchObject({
      response: { status: 401 },
    });
    expect(events).toEqual([]);
  });
});
