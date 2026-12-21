import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { ToastProvider } from '../components/ui/ToastProvider';
import { useAuthStore } from '../store/authStore';

export function LocationProbe() {
  const location = useLocation();
  return <div data-testid="location">{`${location.pathname}${location.search}`}</div>;
}

export function renderAppRoutes(initialEntry, routes) {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <ToastProvider>
        <Routes>{routes}</Routes>
        <LocationProbe />
      </ToastProvider>
    </MemoryRouter>,
  );
}

export function getLocation() {
  return screen.getByTestId('location').textContent;
}

export function getLocationParams() {
  const location = getLocation();
  const queryIndex = location.indexOf('?');
  return new URLSearchParams(queryIndex >= 0 ? location.slice(queryIndex + 1) : '');
}

export function setAuthUser(user) {
  useAuthStore.setState({
    user,
    status: user ? 'authenticated' : 'anonymous',
    initialized: true,
    initializing: false,
    bootError: null,
    authNotice: null,
  });
}

export const customerUser = {
  id: 'customer-1',
  email: 'customer@example.com',
  fullName: 'Aarav Sharma',
  role: 'USER',
  status: 'ACTIVE',
};

export const otherUser = {
  id: 'customer-2',
  email: 'other@example.com',
  fullName: 'Maya Gurung',
  role: 'USER',
  status: 'ACTIVE',
};

export { Route, Routes };
