import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

vi.mock('../lib/realtime', () => ({
  subscribeRealtime: vi.fn(() => () => {}),
  connectRealtime: vi.fn(),
  disconnectRealtime: vi.fn(),
  getConnectionState: vi.fn(() => 'connected'),
  subscribeConnectionState: vi.fn(() => () => {}),
}));

vi.mock('../services/marketplaceService', () => ({
  marketplaceService: {
    getCart: vi.fn(),
    addCartItem: vi.fn(),
    updateCartItem: vi.fn(),
    removeCartItem: vi.fn(),
    clearCart: vi.fn(),
  },
}));

vi.mock('../services/customerService', () => ({
  customerService: {
    getAddresses: vi.fn(),
    createAddress: vi.fn(),
    updateAddress: vi.fn(),
    deleteAddress: vi.fn(),
    getPublicSettings: vi.fn(),
    submitCheckout: vi.fn(),
  },
}));

import { marketplaceService } from '../services/marketplaceService';
import { customerService } from '../services/customerService';
import { useMarketplaceStore } from '../store/marketplaceStore';
import CheckoutPage from '../pages/CheckoutPage';
import { cart, emptyCart } from './marketplaceFixtures';
import {
  address,
  codOrder,
  customer,
  publicSettings,
  secondAddress,
} from './customerFixtures';
import { Route, getLocation, renderAppRoutes, setAuthUser } from './testUtils';

const availableCart = {
  id: 'cart-1',
  items: [
    { ...cart.items[0], quantity: 1, lineTotal: 62000 },
    { ...cart.items[2] },
  ],
  summary: {
    itemCount: 2,
    lineItemCount: 2,
    availableLineCount: 2,
    unavailableCount: 0,
    subtotal: 62900,
    estimatedDeliveryFee: 100,
    estimatedTotal: 63000,
  },
};

function renderCheckout(entry = '/checkout') {
  return renderAppRoutes(entry, [
    <Route key="checkout" path="/checkout" element={<CheckoutPage />} />,
    <Route key="order" path="/account/orders/:id" element={<div>Order detail destination</div>} />,
    <Route key="orders" path="/account/orders" element={<div>Orders destination</div>} />,
    <Route key="cart" path="/cart" element={<div>Cart destination</div>} />,
    <Route key="products" path="/products" element={<div>Products destination</div>} />,
  ]);
}

beforeEach(() => {
  vi.clearAllMocks();
  useMarketplaceStore.getState().resetMarketplace();
  setAuthUser(customer);
  marketplaceService.getCart.mockResolvedValue(availableCart);
  customerService.getAddresses.mockResolvedValue([address, secondAddress]);
  customerService.getPublicSettings.mockResolvedValue(publicSettings);
});

describe('CheckoutPage', () => {
  it('groups items by seller, shows server totals, the free-delivery threshold and the default address', async () => {
    renderCheckout();

    expect(await screen.findByRole('heading', { level: 1, name: 'Checkout' })).toBeInTheDocument();

    const sellerOne = await screen.findByLabelText('Items from Naya Bazar Electronics & Books');
    expect(within(sellerOne).getByText('iPhone 13 128GB')).toBeInTheDocument();
    expect(within(sellerOne).getAllByText('NPR 62,000').length).toBeGreaterThan(0);

    const sellerTwo = screen.getByLabelText('Items from Pokhara Books & Sports');
    expect(within(sellerTwo).getByText('Secondhand Novel')).toBeInTheDocument();
    expect(within(sellerTwo).getAllByText('NPR 900').length).toBeGreaterThan(0);

    const summary = screen.getByRole('heading', { name: 'Order summary' }).closest('aside');
    expect(within(summary).getByText('Products subtotal').closest('div')).toHaveTextContent('NPR 62,900');
    expect(within(summary).getByText('Delivery (estimated)').closest('div')).toHaveTextContent('NPR 100');
    expect(within(summary).getByText('Total payable').closest('div')).toHaveTextContent('NPR 63,000');
    expect(summary).toHaveTextContent(
      'An order of NPR 5,000 or more from one seller gets free delivery.',
    );
    expect(
      within(summary).getByText(/confirmed by the server when you place the order/),
    ).toBeInTheDocument();

    expect(screen.getByRole('radio', { name: /^Home/ })).toBeChecked();
    expect(screen.getByRole('radio', { name: /^Office/ })).not.toBeChecked();
    expect(screen.getByRole('radio', { name: /Cash on Delivery/ })).toBeChecked();
    expect(screen.getByRole('button', { name: /Place order/ })).toBeEnabled();
  });

  it('places a COD order with one idempotency key and blocks accidental double submission', async () => {
    const user = userEvent.setup();
    let resolveCheckout;
    customerService.submitCheckout.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveCheckout = resolve;
        }),
    );
    renderCheckout();

    await screen.findByRole('heading', { level: 1, name: 'Checkout' });
    await user.type(screen.getByLabelText('Order notes'), 'Leave at the gate');
    const button = screen.getByRole('button', { name: /Place order/ });
    await waitFor(() => expect(button).toBeEnabled());

    fireEvent.click(button);
    fireEvent.click(button);
    fireEvent.submit(button.closest('form'));

    await waitFor(() => expect(customerService.submitCheckout).toHaveBeenCalledTimes(1));
    const payload = customerService.submitCheckout.mock.calls[0][0];
    expect(payload).toMatchObject({
      addressId: 'address-1',
      paymentMethod: 'COD',
      notes: 'Leave at the gate',
    });
    expect(typeof payload.idempotencyKey).toBe('string');
    expect(payload.idempotencyKey.length).toBeGreaterThanOrEqual(8);
    expect(screen.getByRole('button', { name: /Placing order/ })).toBeDisabled();

    resolveCheckout({
      checkoutGroupId: 'group-1',
      orders: [codOrder],
      summary: { paymentMethod: 'COD' },
    });

    await waitFor(() => expect(getLocation()).toBe('/account/orders/order-1'));
    expect(await screen.findByText('Order detail destination')).toBeInTheDocument();
  });

  it('places an ONLINE order across multiple sellers and opens the orders list', async () => {
    const user = userEvent.setup();
    const secondOrder = {
      ...codOrder,
      id: 'order-2',
      orderNumber: 'ORD-2026-0002',
      paymentMethod: 'ONLINE',
      sellerId: 'seller-2',
      seller: {
        ...codOrder.seller,
        id: 'seller-2',
        fullName: 'Bikash Thapa',
        salespersonProfile: { businessName: 'Pokhara Books & Sports', city: 'Pokhara' },
      },
    };
    customerService.submitCheckout.mockResolvedValue({
      checkoutGroupId: 'group-2',
      orders: [{ ...codOrder, paymentMethod: 'ONLINE' }, secondOrder],
      summary: { paymentMethod: 'ONLINE' },
    });
    renderCheckout();

    await screen.findByRole('heading', { level: 1, name: 'Checkout' });
    await user.click(screen.getByRole('radio', { name: /Online payment/ }));
    await user.click(screen.getByRole('button', { name: /Place order and pay/ }));

    await waitFor(() =>
      expect(customerService.submitCheckout).toHaveBeenCalledWith(
        expect.objectContaining({ paymentMethod: 'ONLINE' }),
      ),
    );
    await waitFor(() => expect(getLocation()).toBe('/account/orders'));
    expect(await screen.findByText('Orders destination')).toBeInTheDocument();
  });

  it('keeps online payment disabled when settings disable it or cannot be loaded', async () => {
    customerService.getPublicSettings.mockResolvedValue({
      ...publicSettings,
      onlinePaymentsEnabled: false,
    });
    renderCheckout();

    expect(await screen.findByRole('heading', { level: 1, name: 'Checkout' })).toBeInTheDocument();
    const disabledOnline = screen.getByRole('radio', { name: /Online payment/ });
    await waitFor(() => expect(disabledOnline).toBeDisabled());
    expect(screen.getByText('Online payment is not available right now.')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Cash on Delivery/ })).toBeChecked();
  });

  it('falls back to Cash on Delivery when public settings fail to load', async () => {
    customerService.getPublicSettings.mockRejectedValue(new Error('Settings unavailable'));
    renderCheckout();

    expect(await screen.findByRole('heading', { level: 1, name: 'Checkout' })).toBeInTheDocument();
    const online = screen.getByRole('radio', { name: /Online payment/ });
    expect(online).toBeDisabled();
    expect(screen.getByRole('button', { name: /Place order/ })).toBeEnabled();
  });

  it('blocks checkout while unavailable items remain and lists the issues', async () => {
    const user = userEvent.setup();
    marketplaceService.getCart.mockResolvedValue(cart);
    renderCheckout();

    await screen.findByRole('heading', { level: 1, name: 'Checkout' });
    expect(
      await screen.findByText('Some items in your cart are unavailable'),
    ).toBeInTheDocument();
    const unavailable = screen.getByRole('heading', {
      name: 'Unavailable items (excluded from your total)',
    }).closest('section');
    expect(within(unavailable).getByText('Herbal Skincare Set')).toBeInTheDocument();
    expect(within(unavailable).getByText(/Only 2 unit\(s\) available/)).toBeInTheDocument();
    expect(within(unavailable).getByRole('link', { name: 'Update my cart' })).toHaveAttribute(
      'href',
      '/cart',
    );

    const placeButton = screen.getByRole('button', { name: /Place order/ });
    expect(placeButton).toBeDisabled();
    await user.click(placeButton);
    expect(customerService.submitCheckout).not.toHaveBeenCalled();
  });

  it('handles stock changes during checkout, refreshes the cart, and retries with the same key', async () => {
    const user = userEvent.setup();
    customerService.submitCheckout
      .mockRejectedValueOnce({
        response: {
          status: 422,
          data: {
            code: 'INSUFFICIENT_STOCK',
            message: 'Only 1 unit(s) of "iPhone 13 128GB" are available',
          },
        },
      })
      .mockResolvedValueOnce({
        checkoutGroupId: 'group-1',
        orders: [codOrder],
        summary: { paymentMethod: 'COD' },
      });
    renderCheckout();

    await screen.findByRole('heading', { level: 1, name: 'Checkout' });
    await user.click(screen.getByRole('button', { name: /Place order/ }));

    expect(
      await screen.findByText('Only 1 unit(s) of "iPhone 13 128GB" are available'),
    ).toBeInTheDocument();
    await waitFor(() => expect(marketplaceService.getCart).toHaveBeenCalledTimes(2));
    expect(getLocation()).toBe('/checkout');

    const retryButton = screen.getByRole('button', { name: /Place order/ });
    await waitFor(() => expect(retryButton).toBeEnabled());
    await user.click(retryButton);

    await waitFor(() => expect(customerService.submitCheckout).toHaveBeenCalledTimes(2));
    const [first, second] = customerService.submitCheckout.mock.calls.map((call) => call[0]);
    expect(second.idempotencyKey).toBe(first.idempotencyKey);
    await waitFor(() => expect(getLocation()).toBe('/account/orders/order-1'));
  });

  it('shows an empty cart state with no checkout form', async () => {
    marketplaceService.getCart.mockResolvedValue(emptyCart);
    renderCheckout();

    expect(await screen.findByText('Your cart is empty')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Start shopping' })).toHaveAttribute('href', '/products');
    expect(screen.queryByRole('button', { name: /Place order/ })).not.toBeInTheDocument();
  });

  it('requires a delivery address and lets the customer add one without leaving checkout', async () => {
    const user = userEvent.setup();
    const newAddress = {
      ...secondAddress,
      id: 'address-3',
      label: 'Parents',
      fullName: 'Maya Gurung',
      city: 'Bhaktapur',
    };
    customerService.getAddresses
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([address, newAddress]);
    customerService.createAddress.mockResolvedValue(newAddress);
    customerService.submitCheckout.mockResolvedValue({
      checkoutGroupId: 'group-1',
      orders: [codOrder],
      summary: { paymentMethod: 'COD' },
    });
    renderCheckout();

    await screen.findByRole('heading', { level: 1, name: 'Checkout' });
    expect(await screen.findByText('No delivery address yet')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Place order/ })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Add a delivery address' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText(/^Full name/), 'Maya Gurung');
    await user.type(within(dialog).getByLabelText(/^Phone number/), '+9779800012345');
    await user.type(within(dialog).getByLabelText(/^Address line 1/), 'Durbar Square');
    await user.type(within(dialog).getByLabelText(/^City/), 'Bhaktapur');
    await user.click(within(dialog).getByRole('button', { name: 'Add address' }));

    await waitFor(() => expect(customerService.createAddress).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('Delivery address added.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await screen.findByRole('radio', { name: /Parents/ })).toBeChecked();

    await user.click(screen.getByRole('button', { name: /Place order/ }));
    await waitFor(() =>
      expect(customerService.submitCheckout).toHaveBeenCalledWith(
        expect.objectContaining({ addressId: 'address-3' }),
      ),
    );
  });

  it('shows a load error when the cart cannot be loaded and retries', async () => {
    const user = userEvent.setup();
    marketplaceService.getCart
      .mockRejectedValueOnce(new Error('Cart service down'))
      .mockResolvedValueOnce(availableCart);
    renderCheckout();

    expect(await screen.findByText("We couldn't load your cart")).toBeInTheDocument();
    expect(screen.getByText('Cart service down')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Checkout' })).toBeInTheDocument();
  });
});
