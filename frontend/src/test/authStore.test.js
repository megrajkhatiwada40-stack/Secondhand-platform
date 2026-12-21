import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../lib/api', () => ({
  refreshSession: vi.fn(),
}));

vi.mock('../services/authService', () => ({
  authService: {
    login: vi.fn(),
    logout: vi.fn(),
    logoutAll: vi.fn(),
    changePassword: vi.fn(),
    updateMe: vi.fn(),
  },
}));

import { refreshSession } from '../lib/api';
import { authService } from '../services/authService';
import {
  getAccessToken,
  notifySessionExpired,
  notifySessionRefreshed,
  setAccessToken,
} from '../lib/tokenManager';
import { useAuthStore } from '../store/authStore';

const user = {
  id: 'user-1',
  email: 'user@example.com',
  fullName: 'Test User',
  phone: '+9779800012345',
  role: 'USER',
  status: 'ACTIVE',
  createdAt: '2026-01-01T00:00:00.000Z',
};

function resetStore() {
  setAccessToken(null);
  useAuthStore.setState({
    user: null,
    status: 'anonymous',
    initialized: false,
    initializing: false,
    bootError: null,
    authNotice: null,
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  resetStore();
});

describe('Auth store bootstrap', () => {
  it('restores a session from the refresh cookie on startup', async () => {
    refreshSession.mockResolvedValue({ accessToken: 'access-1', user });

    await useAuthStore.getState().initialize();

    expect(refreshSession).toHaveBeenCalledWith({ notifyOnFailure: false });
    expect(useAuthStore.getState()).toMatchObject({
      user,
      status: 'authenticated',
      initialized: true,
      initializing: false,
      bootError: null,
    });
  });

  it('deduplicates concurrent initialize calls', async () => {
    refreshSession.mockResolvedValue({ accessToken: 'access-1', user });

    await Promise.all([
      useAuthStore.getState().initialize(),
      useAuthStore.getState().initialize(),
    ]);

    expect(refreshSession).toHaveBeenCalledTimes(1);
  });

  it('starts as anonymous when there is no valid refresh session', async () => {
    const error = new Error('Refresh token is required');
    error.response = {
      status: 401,
      data: { success: false, code: 'MISSING_REFRESH_TOKEN', message: 'Refresh token is required' },
    };
    refreshSession.mockRejectedValue(error);

    await useAuthStore.getState().initialize();

    expect(useAuthStore.getState()).toMatchObject({
      user: null,
      status: 'anonymous',
      initialized: true,
      bootError: null,
      authNotice: null,
    });
  });

  it('surfaces a boot error when the backend cannot be reached', async () => {
    refreshSession.mockRejectedValue(new Error('Network Error'));

    await useAuthStore.getState().initialize();

    expect(useAuthStore.getState()).toMatchObject({
      user: null,
      status: 'anonymous',
      initialized: true,
      bootError: 'Network Error',
    });
  });
});

describe('Auth store session actions', () => {
  it('logs in, stores the access token in memory, and sets the user', async () => {
    authService.login.mockResolvedValue({ accessToken: 'access-login', user });
    useAuthStore.setState({ authNotice: 'Old notice' });

    const loggedIn = await useAuthStore.getState().login({
      email: 'user@example.com',
      password: 'Password123',
    });

    expect(authService.login).toHaveBeenCalledWith({
      email: 'user@example.com',
      password: 'Password123',
    });
    expect(loggedIn).toEqual(user);
    expect(getAccessToken()).toBe('access-login');
    expect(useAuthStore.getState()).toMatchObject({
      user,
      status: 'authenticated',
      authNotice: null,
    });
  });

  it('does not alter session state when login fails', async () => {
    authService.login.mockRejectedValue(new Error('Invalid credentials'));

    await expect(
      useAuthStore.getState().login({ email: 'user@example.com', password: 'wrong' }),
    ).rejects.toThrow('Invalid credentials');

    expect(getAccessToken()).toBeNull();
    expect(useAuthStore.getState().user).toBeNull();
    expect(useAuthStore.getState().status).toBe('anonymous');
  });

  it('clears local state on logout even when the logout request fails', async () => {
    setAccessToken('access-1');
    useAuthStore.setState({ user, status: 'authenticated' });
    authService.logout.mockRejectedValue(new Error('Network Error'));

    await useAuthStore.getState().logout();

    expect(getAccessToken()).toBeNull();
    expect(useAuthStore.getState()).toMatchObject({
      user: null,
      status: 'anonymous',
      authNotice: 'You have been signed out.',
    });
  });

  it('logs out of all sessions and sets a notice', async () => {
    setAccessToken('access-1');
    useAuthStore.setState({ user, status: 'authenticated' });
    authService.logoutAll.mockResolvedValue({ revokedSessions: 2 });

    await useAuthStore.getState().logoutAll();

    expect(authService.logoutAll).toHaveBeenCalledTimes(1);
    expect(getAccessToken()).toBeNull();
    expect(useAuthStore.getState()).toMatchObject({
      user: null,
      status: 'anonymous',
      authNotice: 'You have been signed out of all sessions.',
    });
  });

  it('keeps the session when logout-all fails', async () => {
    setAccessToken('access-1');
    useAuthStore.setState({ user, status: 'authenticated' });
    authService.logoutAll.mockRejectedValue(new Error('Server unavailable'));

    await expect(useAuthStore.getState().logoutAll()).rejects.toThrow('Server unavailable');

    expect(getAccessToken()).toBe('access-1');
    expect(useAuthStore.getState().user).toEqual(user);
  });

  it('clears the session after changing password and requires signing in again', async () => {
    setAccessToken('access-1');
    useAuthStore.setState({ user, status: 'authenticated' });
    authService.changePassword.mockResolvedValue({ changed: true });

    await useAuthStore.getState().changePassword({
      currentPassword: 'Password123',
      newPassword: 'NewPassword456',
    });

    expect(getAccessToken()).toBeNull();
    expect(useAuthStore.getState()).toMatchObject({
      user: null,
      status: 'anonymous',
      authNotice: 'Password changed successfully. Please sign in again with your new password.',
    });
  });

  it('merges profile updates without dropping existing user fields', async () => {
    const sellerUser = { ...user, role: 'SALESPERSON', salespersonProfile: { status: 'PENDING' } };
    useAuthStore.setState({ user: sellerUser, status: 'authenticated' });
    authService.updateMe.mockResolvedValue({
      id: user.id,
      fullName: 'Updated Name',
      phone: '+9779800099999',
      avatarUrl: null,
    });

    await useAuthStore.getState().updateProfile({
      fullName: 'Updated Name',
      phone: '+9779800099999',
      avatarUrl: null,
    });

    expect(useAuthStore.getState().user).toMatchObject({
      id: user.id,
      email: user.email,
      role: 'SALESPERSON',
      fullName: 'Updated Name',
      phone: '+9779800099999',
      avatarUrl: null,
      salespersonProfile: { status: 'PENDING' },
    });
  });
});

describe('Auth store session event synchronization', () => {
  it('updates user and status when an API refresh succeeds', () => {
    useAuthStore.setState({ user: { ...user, fullName: 'Old Name' }, status: 'anonymous' });

    notifySessionRefreshed({
      accessToken: 'new-access',
      user: { ...user, fullName: 'New Name' },
    });

    expect(useAuthStore.getState()).toMatchObject({
      status: 'authenticated',
      user: { ...user, fullName: 'New Name' },
    });
  });

  it('clears the user and stores the reason when a session expires', () => {
    useAuthStore.setState({ user, status: 'authenticated' });

    notifySessionExpired('Your account has been suspended. Please contact support.');

    expect(useAuthStore.getState()).toMatchObject({
      user: null,
      status: 'anonymous',
      authNotice: 'Your account has been suspended. Please contact support.',
    });
  });
});
