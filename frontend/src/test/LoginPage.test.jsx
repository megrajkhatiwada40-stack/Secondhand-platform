import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

vi.mock('../services/authService', () => ({
  authService: {
    login: vi.fn(),
    logout: vi.fn(),
    logoutAll: vi.fn(),
    changePassword: vi.fn(),
    updateMe: vi.fn(),
  },
}));

import { authService } from '../services/authService';
import { setAccessToken } from '../lib/tokenManager';
import { useAuthStore } from '../store/authStore';
import LoginPage from '../pages/LoginPage';

function renderLogin(initialEntry = '/login') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/account" element={<div>Account destination</div>} />
        <Route path="/seller" element={<div>Seller destination</div>} />
        <Route path="/admin" element={<div>Admin destination</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  setAccessToken(null);
  useAuthStore.setState({
    user: null,
    status: 'anonymous',
    initialized: true,
    initializing: false,
    bootError: null,
    authNotice: null,
  });
});

describe('LoginPage', () => {
  it('shows validation errors without calling the API for invalid input', async () => {
    const user = userEvent.setup();
    renderLogin();

    await user.click(screen.getByRole('button', { name: /sign in/i }));

    expect(await screen.findByText('Enter a valid email address')).toBeInTheDocument();
    expect(screen.getByText('Password is required')).toBeInTheDocument();
    expect(authService.login).not.toHaveBeenCalled();
  });

  it('signs in, normalizes the email, and redirects a customer to their account', async () => {
    const user = userEvent.setup();
    authService.login.mockResolvedValue({
      accessToken: 'access-token',
      refreshToken: 'refresh-token',
      user: {
        id: 'customer-1',
        email: 'aarav@example.com',
        fullName: 'Aarav Sharma',
        role: 'USER',
        status: 'ACTIVE',
      },
    });

    renderLogin();

    await user.type(screen.getByLabelText(/email address/i), 'Aarav@Example.COM');
    await user.type(screen.getByLabelText(/^password/i), 'Password123');
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    expect(await screen.findByText('Account destination')).toBeInTheDocument();
    await waitFor(() =>
      expect(authService.login).toHaveBeenCalledWith({
        email: 'aarav@example.com',
        password: 'Password123',
      }),
    );
  });

  it('redirects a salesperson to the seller workspace after login', async () => {
    const user = userEvent.setup();
    authService.login.mockResolvedValue({
      accessToken: 'access-token',
      refreshToken: 'refresh-token',
      user: {
        id: 'seller-1',
        email: 'seller@example.com',
        fullName: 'Sita Maharjan',
        role: 'SALESPERSON',
        status: 'ACTIVE',
      },
    });

    renderLogin();

    await user.type(screen.getByLabelText(/email address/i), 'seller@example.com');
    await user.type(screen.getByLabelText(/^password/i), 'Password123');
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    expect(await screen.findByText('Seller destination')).toBeInTheDocument();
  });

  it('shows the lockout duration returned by the backend', async () => {
    const user = userEvent.setup();
    authService.login.mockRejectedValue({
      response: {
        status: 423,
        data: {
          success: false,
          code: 'ACCOUNT_LOCKED',
          message: 'Account temporarily locked due to too many failed login attempts',
          details: { retryAfterSeconds: 900 },
        },
      },
    });

    renderLogin();

    await user.type(screen.getByLabelText(/email address/i), 'user@example.com');
    await user.type(screen.getByLabelText(/^password/i), 'WrongPassword1');
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    expect(
      await screen.findByText(/Too many failed sign-in attempts\. Please try again in 15 minutes\./),
    ).toBeInTheDocument();
  });

  it('displays a notice passed through navigation state', () => {
    renderLogin({
      pathname: '/login',
      state: {
        email: 'new@example.com',
        notice: 'Account created successfully. Sign in to continue.',
      },
    });

    expect(screen.getByText('Account created successfully. Sign in to continue.')).toBeInTheDocument();
    expect(screen.getByLabelText(/email address/i)).toHaveValue('new@example.com');
  });

  it('shows the session-expired notice from the store and clears it', () => {
    useAuthStore.setState({
      authNotice: 'Your session has ended. Please sign in again.',
    });

    renderLogin();

    expect(screen.getByText('Your session has ended. Please sign in again.')).toBeInTheDocument();
    expect(useAuthStore.getState().authNotice).toBeNull();
  });
});
