import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

vi.mock('../lib/realtime', () => ({
  subscribeRealtime: vi.fn(() => () => {}),
  connectRealtime: vi.fn(),
  disconnectRealtime: vi.fn(),
  getConnectionState: vi.fn(() => 'connected'),
  subscribeConnectionState: vi.fn(() => () => {}),
}));

vi.mock('../services/customerService', () => ({
  customerService: {
    getOrders: vi.fn(),
    getNotifications: vi.fn(),
    markNotificationRead: vi.fn(),
    markAllNotificationsRead: vi.fn(),
    getAddresses: vi.fn(),
    createAddress: vi.fn(),
    updateAddress: vi.fn(),
    deleteAddress: vi.fn(),
    getPublicSettings: vi.fn(),
  },
}));

import { customerService } from '../services/customerService';
import { useNotificationStore } from '../store/notificationStore';
import CustomerDashboardPage from '../pages/CustomerDashboardPage';
import AddressesPage from '../pages/AddressesPage';
import {
  address,
  codOrder,
  customer,
  deliveredOrder,
  notifications,
  secondAddress,
} from './customerFixtures';
import { Route, renderAppRoutes, setAuthUser } from './testUtils';

function renderDashboard() {
  return renderAppRoutes('/account', [
    <Route key="account" path="/account" element={<CustomerDashboardPage />} />,
    <Route key="orders" path="/account/orders" element={<div>Orders destination</div>} />,
    <Route key="profile" path="/account/profile" element={<div>Profile destination</div>} />,
    <Route key="products" path="/products" element={<div>Products destination</div>} />,
  ]);
}

beforeEach(() => {
  vi.clearAllMocks();
  setAuthUser(customer);
  useNotificationStore.getState().reset();
  customerService.getOrders.mockResolvedValue({
    items: [codOrder, deliveredOrder],
    meta: { total: 2, page: 1, limit: 100 },
  });
  customerService.getNotifications.mockResolvedValue({
    items: notifications,
    meta: { total: 3, unreadCount: 2 },
  });
});

describe('CustomerDashboardPage', () => {
  it('shows purchase stats, recent orders, profile info and recent notifications', async () => {
    renderDashboard();

    expect(
      await screen.findByRole('heading', { level: 1, name: /Welcome back, Aarav/ }),
    ).toBeInTheDocument();

    const stats = screen.getByRole('region', { name: 'Purchase overview' });
    expect(within(stats).getByText('Total purchases').closest('.rounded-2xl')).toHaveTextContent(
      'NPR 124,000',
    );
    expect(within(stats).getByText('Pending orders').closest('.rounded-2xl')).toHaveTextContent('1');
    expect(within(stats).getByText('Delivered orders').closest('.rounded-2xl')).toHaveTextContent('1');
    expect(within(stats).getByText('All orders').closest('.rounded-2xl')).toHaveTextContent('2');

    const recentOrders = screen.getByRole('heading', { name: 'Recent orders' }).closest('section');
    expect(within(recentOrders).getByText('ORD-2026-0001')).toBeInTheDocument();
    expect(within(recentOrders).getByText('ORD-2026-0005')).toBeInTheDocument();

    const recentNotifications = screen
      .getByRole('heading', { name: 'Recent notifications' })
      .closest('section');
    expect(within(recentNotifications).getByText('Order placed')).toBeInTheDocument();
    expect(within(recentNotifications).getByText('Payment received')).toBeInTheDocument();

    expect(screen.getAllByText('aarav@example.com').length).toBeGreaterThan(0);
    expect(screen.getByRole('link', { name: /View all orders/ })).toHaveAttribute(
      'href',
      '/account/orders',
    );
  });

  it('shows empty states when the customer has no orders or notifications', async () => {
    customerService.getOrders.mockResolvedValue({ items: [], meta: { total: 0 } });
    customerService.getNotifications.mockResolvedValue({
      items: [],
      meta: { total: 0, unreadCount: 0 },
    });
    renderDashboard();

    expect(await screen.findByText('No orders yet')).toBeInTheDocument();
    expect(screen.getByText(/No notifications yet/)).toBeInTheDocument();
  });

  it('shows a load error and retries', async () => {
    const user = userEvent.setup();
    customerService.getOrders
      .mockRejectedValueOnce({ response: { status: 500, data: { message: 'Orders unavailable' } } })
      .mockResolvedValueOnce({ items: [codOrder], meta: { total: 1 } });
    renderDashboard();

    expect(await screen.findByText("We couldn't load your dashboard")).toBeInTheDocument();
    expect(screen.getByText('Orders unavailable')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('ORD-2026-0001')).toBeInTheDocument();
    expect(customerService.getOrders).toHaveBeenCalledTimes(2);
  });

  it('marks a notification as read from the dashboard', async () => {
    const user = userEvent.setup();
    customerService.markNotificationRead.mockResolvedValue({
      ...notifications[0],
      isRead: true,
      readAt: '2026-02-03T00:00:00.000Z',
    });
    renderDashboard();

    const button = await screen.findByRole('button', { name: 'Mark "Order placed" as read' });
    await user.click(button);

    await waitFor(() =>
      expect(customerService.markNotificationRead).toHaveBeenCalledWith('notification-1'),
    );
    expect(useNotificationStore.getState().unreadCount).toBe(1);
  });
});

describe('AddressesPage', () => {
  beforeEach(() => {
    customerService.getAddresses.mockResolvedValue([address, secondAddress]);
  });

  function renderAddresses() {
    return renderAppRoutes('/account/addresses', [
      <Route key="addresses" path="/account/addresses" element={<AddressesPage />} />,
    ]);
  }

  async function fillAddressForm(user, { fullName = 'Maya Gurung', phone = '+9779800012345', line1 = 'Lakeside Road', city = 'Pokhara' } = {}) {
    await user.type(screen.getByLabelText(/^Full name/), fullName);
    await user.type(screen.getByLabelText(/^Phone number/), phone);
    await user.type(screen.getByLabelText(/^Address line 1/), line1);
    await user.type(screen.getByLabelText(/^City/), city);
  }

  it('lists addresses with the default badge and sets another address as default', async () => {
    const user = userEvent.setup();
    customerService.updateAddress.mockResolvedValue({ ...secondAddress, isDefault: true });
    customerService.getAddresses
      .mockResolvedValueOnce([address, secondAddress])
      .mockResolvedValueOnce([
        { ...address, isDefault: false },
        { ...secondAddress, isDefault: true },
      ]);
    renderAddresses();

    expect(await screen.findByRole('heading', { name: 'Delivery addresses' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Home' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Office' })).toBeInTheDocument();
    expect(screen.getByText('Default')).toBeInTheDocument();
    expect(screen.getByText('Baneshwor Height')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Set Office as default' }));

    await waitFor(() =>
      expect(customerService.updateAddress).toHaveBeenCalledWith('address-2', { isDefault: true }),
    );
    expect(await screen.findByText('Default delivery address updated.')).toBeInTheDocument();
    await waitFor(() => expect(customerService.getAddresses).toHaveBeenCalledTimes(2));
    expect(screen.queryByRole('button', { name: 'Set Office as default' })).not.toBeInTheDocument();
  });

  it('validates the address form before calling the API and adds a new address', async () => {
    const user = userEvent.setup();
    customerService.createAddress.mockResolvedValue({ ...secondAddress, id: 'address-3', label: 'Home' });
    customerService.getAddresses
      .mockResolvedValueOnce([address, secondAddress])
      .mockResolvedValueOnce([address, secondAddress]);
    renderAddresses();

    await screen.findByRole('heading', { name: 'Delivery addresses' });
    await user.click(screen.getByRole('button', { name: 'Add address' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Add address' }));

    expect(await within(dialog).findByText('Full name must be at least 2 characters')).toBeInTheDocument();
    expect(within(dialog).getByText('Enter a valid phone number (7–20 digits)')).toBeInTheDocument();
    expect(customerService.createAddress).not.toHaveBeenCalled();

    await fillAddressForm(user, {});
    await user.clear(within(dialog).getByLabelText(/^Address label/));
    await user.type(within(dialog).getByLabelText(/^Address label/), 'Home');
    await user.click(within(dialog).getByRole('button', { name: 'Add address' }));

    await waitFor(() =>
      expect(customerService.createAddress).toHaveBeenCalledWith(
        expect.objectContaining({
          label: 'Home',
          fullName: 'Maya Gurung',
          phone: '+9779800012345',
          line1: 'Lakeside Road',
          line2: null,
          city: 'Pokhara',
          state: null,
          postalCode: null,
          country: 'Nepal',
        }),
      ),
    );
    expect(await screen.findByText('Delivery address added.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('edits an address and shows server validation errors', async () => {
    const user = userEvent.setup();
    customerService.updateAddress
      .mockRejectedValueOnce({
        response: {
          status: 422,
          data: {
            code: 'VALIDATION_ERROR',
            message: 'Validation failed',
            details: [{ path: 'body.phone', message: 'Invalid phone number' }],
          },
        },
      })
      .mockResolvedValueOnce({ ...address, city: 'Lalitpur' });
    customerService.getAddresses
      .mockResolvedValueOnce([address, secondAddress])
      .mockResolvedValueOnce([{ ...address, city: 'Lalitpur' }, secondAddress]);
    renderAddresses();

    await screen.findByRole('heading', { name: 'Delivery addresses' });
    await user.click(screen.getByRole('button', { name: 'Edit Home' }));
    const dialog = await screen.findByRole('dialog');

    const phoneInput = within(dialog).getByLabelText(/^Phone number/);
    await user.clear(phoneInput);
    await user.type(phoneInput, '+9779800099999');
    expect(within(dialog).getByLabelText(/Use as my default/)).toBeDisabled();
    await user.click(within(dialog).getByRole('button', { name: 'Save address' }));

    await waitFor(() =>
      expect(customerService.updateAddress).toHaveBeenCalledWith(
        'address-1',
        expect.objectContaining({ isDefault: true, phone: '+9779800099999' }),
      ),
    );
    expect(await within(dialog).findByText('Invalid phone number')).toBeInTheDocument();

    const cityInput = within(dialog).getByLabelText(/^City/);
    await user.clear(cityInput);
    await user.type(cityInput, 'Lalitpur');
    await user.click(within(dialog).getByRole('button', { name: 'Save address' }));

    expect(await screen.findByText('Delivery address updated.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await screen.findByText(/Lalitpur/)).toBeInTheDocument();
  });

  it('asks for confirmation before deleting the default address and explains auto-promotion', async () => {
    const user = userEvent.setup();
    customerService.deleteAddress.mockResolvedValue({ id: 'address-1', deleted: true });
    customerService.getAddresses
      .mockResolvedValueOnce([address, secondAddress])
      .mockResolvedValueOnce([{ ...secondAddress, isDefault: true }]);
    renderAddresses();

    await screen.findByRole('heading', { name: 'Delivery addresses' });
    await user.click(screen.getByRole('button', { name: 'Delete Home' }));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('heading', { name: 'Delete this address?' })).toBeInTheDocument();
    expect(
      within(dialog).getByText(/another saved address becomes your default automatically/i),
    ).toBeInTheDocument();
    expect(customerService.deleteAddress).not.toHaveBeenCalled();

    await user.click(within(dialog).getByRole('button', { name: 'Delete address' }));

    await waitFor(() => expect(customerService.deleteAddress).toHaveBeenCalledWith('address-1'));
    expect(
      await screen.findByText('Address deleted. Another address is now your default.'),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByRole('heading', { level: 2, name: 'Home' })).not.toBeInTheDocument(),
    );
  });

  it('shows an empty state and a load error with retry', async () => {
    const user = userEvent.setup();
    customerService.getAddresses
      .mockRejectedValueOnce(new Error('Address service down'))
      .mockResolvedValueOnce([]);
    renderAddresses();

    expect(await screen.findByText("We couldn't load your addresses")).toBeInTheDocument();
    expect(screen.getByText('Address service down')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByText('No delivery addresses yet')).toBeInTheDocument();
  });
});
