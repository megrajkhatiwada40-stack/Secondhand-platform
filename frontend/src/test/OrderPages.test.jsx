import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const { realtimeHandlers, emitRealtime } = vi.hoisted(() => {
  const handlers = new Map();
  return {
    realtimeHandlers: handlers,
    emitRealtime: (event, payload) => {
      const set = handlers.get(event);
      if (set) [...set].forEach((handler) => handler(payload));
    },
  };
});

vi.mock('../lib/realtime', () => ({
  subscribeRealtime: vi.fn((event, handler) => {
    if (!realtimeHandlers.has(event)) realtimeHandlers.set(event, new Set());
    realtimeHandlers.get(event).add(handler);
    return () => realtimeHandlers.get(event)?.delete(handler);
  }),
  connectRealtime: vi.fn(),
  disconnectRealtime: vi.fn(),
  getConnectionState: vi.fn(() => 'connected'),
  subscribeConnectionState: vi.fn(() => () => {}),
}));

vi.mock('../lib/navigation', () => ({
  navigateToExternal: vi.fn(),
}));

vi.mock('../services/customerService', () => ({
  customerService: {
    getOrders: vi.fn(),
    getOrder: vi.fn(),
    getPublicSettings: vi.fn(),
    cancelOrder: vi.fn(),
    confirmOrderDelivery: vi.fn(),
    requestOrderReturn: vi.fn(),
    disputeOrder: vi.fn(),
    initiateOnlinePayment: vi.fn(),
    createReview: vi.fn(),
  },
}));

import { navigateToExternal } from '../lib/navigation';
import { customerService } from '../services/customerService';
import OrdersPage from '../pages/OrdersPage';
import OrderDetailPage from '../pages/OrderDetailPage';
import {
  cancelledPaidOrder,
  codOrder,
  customer,
  deliveredOrder,
  onlineFailedOrder,
  onlinePendingOrder,
  ordersMeta,
  publicSettings,
  reviewedDeliveredOrder,
  shippedCodOrder,
} from './customerFixtures';
import { Route, getLocation, renderAppRoutes, setAuthUser } from './testUtils';

const DAY_MS = 24 * 60 * 60 * 1000;

function recentDeliveredOrder(daysAgo = 1) {
  return {
    ...deliveredOrder,
    deliveredAt: new Date(Date.now() - daysAgo * DAY_MS).toISOString(),
  };
}

function renderOrdersPage(initialEntry = '/account/orders') {
  return renderAppRoutes(initialEntry, [
    <Route key="orders" path="/account/orders" element={<OrdersPage />} />,
    <Route key="order" path="/account/orders/:id" element={<div>Order detail destination</div>} />,
    <Route key="products" path="/products" element={<div>Products destination</div>} />,
  ]);
}

function renderOrderDetail(initialEntry = '/account/orders/order-1') {
  return renderAppRoutes(initialEntry, [
    <Route key="order" path="/account/orders/:id" element={<OrderDetailPage />} />,
    <Route key="orders" path="/account/orders" element={<div>Orders destination</div>} />,
    <Route key="product" path="/products/:id" element={<div>Product destination</div>} />,
    <Route key="seller" path="/salespeople/:id" element={<div>Seller destination</div>} />,
    <Route key="messages" path="/account/messages/:conversationId" element={<div>Messages</div>} />,
  ]);
}

beforeEach(() => {
  vi.clearAllMocks();
  realtimeHandlers.clear();
  setAuthUser(customer);
  customerService.getPublicSettings.mockResolvedValue(publicSettings);
});

describe('OrdersPage', () => {
  it('lists orders, filters by status and payment status through the URL, and searches', async () => {
    const user = userEvent.setup();
    customerService.getOrders.mockResolvedValue({
      items: [codOrder, deliveredOrder],
      meta: ordersMeta(1, 2),
    });
    renderOrdersPage();

    expect(await screen.findByRole('heading', { level: 1, name: 'My orders' })).toBeInTheDocument();
    expect(await screen.findByText('ORD-2026-0001')).toBeInTheDocument();
    expect(screen.getByText('ORD-2026-0005')).toBeInTheDocument();
    expect(screen.getByText('2 orders found')).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Order status'), 'SHIPPED');
    await waitFor(() => expect(getLocation()).toBe('/account/orders?status=SHIPPED'));
    await waitFor(() =>
      expect(customerService.getOrders).toHaveBeenLastCalledWith(
        expect.objectContaining({ status: 'SHIPPED', page: 1, limit: 10 }),
      ),
    );

    await user.selectOptions(screen.getByLabelText('Payment status'), 'PAID');
    await waitFor(() =>
      expect(getLocation()).toBe('/account/orders?status=SHIPPED&paymentStatus=PAID'),
    );

    await user.type(screen.getByLabelText('Search by order number'), 'ORD-2026');
    await user.click(screen.getByRole('button', { name: 'Search' }));
    await waitFor(() =>
      expect(getLocation()).toBe('/account/orders?status=SHIPPED&paymentStatus=PAID&search=ORD-2026'),
    );
    await waitFor(() =>
      expect(customerService.getOrders).toHaveBeenLastCalledWith(
        expect.objectContaining({ search: 'ORD-2026', status: 'SHIPPED', paymentStatus: 'PAID' }),
      ),
    );

    await user.click(screen.getByRole('button', { name: 'Clear' }));
    await waitFor(() => expect(getLocation()).toBe('/account/orders'));
  });

  it('does not restore a cleared search when a status filter is applied immediately afterwards', async () => {
    customerService.getOrders.mockResolvedValue({ items: [codOrder], meta: ordersMeta(1, 1) });
    renderOrdersPage('/account/orders?search=ORD-2026');

    expect(await screen.findByText('ORD-2026-0001')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    fireEvent.change(screen.getByLabelText('Order status'), { target: { value: 'DISPUTED' } });

    await waitFor(() => expect(getLocation()).toBe('/account/orders?status=DISPUTED'));
    await waitFor(() =>
      expect(customerService.getOrders).toHaveBeenLastCalledWith(
        expect.objectContaining({ status: 'DISPUTED', search: '' }),
      ),
    );
  });

  it('shows the multi-order checkout success banner with links and online payment guidance', async () => {
    customerService.getOrders.mockResolvedValue({ items: [], meta: ordersMeta(1, 0) });
    renderOrdersPage({
      pathname: '/account/orders',
      state: {
        paymentMethod: 'ONLINE',
        placedOrders: [
          { id: 'order-1', orderNumber: 'ORD-2026-0001', total: 62000, sellerName: 'Naya Bazar Electronics & Books' },
          { id: 'order-2', orderNumber: 'ORD-2026-0002', total: 900, sellerName: 'Pokhara Books & Sports' },
        ],
      },
    });

    expect(await screen.findByText('2 orders placed successfully')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'ORD-2026-0001' })).toHaveAttribute(
      'href',
      '/account/orders/order-1',
    );
    expect(screen.getByRole('link', { name: 'ORD-2026-0002' })).toHaveAttribute(
      'href',
      '/account/orders/order-2',
    );
    expect(
      screen.getByText('These orders use online payment. Open each order to complete its payment.'),
    ).toBeInTheDocument();
    expect(screen.getByText('No orders yet')).toBeInTheDocument();
  });

  it('shows distinct empty states for no orders and for filters with no matches', async () => {
    const user = userEvent.setup();
    customerService.getOrders.mockResolvedValue({ items: [], meta: ordersMeta(1, 0) });
    renderOrdersPage();
    expect(await screen.findByText('No orders yet')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Start shopping' })).toHaveAttribute('href', '/products');

    renderOrdersPage('/account/orders?status=CANCELLED');
    expect(await screen.findByText('No orders match these filters')).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: 'Clear filters' })[1]);
    expect(await screen.findByText('No orders yet')).toBeInTheDocument();
  });

  it('shows an error state and retries loading orders', async () => {
    const user = userEvent.setup();
    customerService.getOrders
      .mockRejectedValueOnce({ response: { status: 500, data: { message: 'Orders service down' } } })
      .mockResolvedValueOnce({ items: [codOrder], meta: ordersMeta(1, 1) });
    renderOrdersPage();

    expect(await screen.findByText("We couldn't load your orders")).toBeInTheDocument();
    expect(screen.getByText('Orders service down')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByText('ORD-2026-0001')).toBeInTheDocument();
  });
});

describe('OrderDetailPage', () => {
  it('renders order snapshot, seller, address, payment, tracking history and only eligible actions', async () => {
    customerService.getOrder.mockResolvedValue(codOrder);
    renderOrderDetail();

    expect(
      await screen.findByRole('heading', { level: 1, name: 'ORD-2026-0001' }),
    ).toBeInTheDocument();
    expect(screen.getAllByText('Pending').length).toBeGreaterThan(0);
    expect(screen.getByText('Naya Bazar Electronics & Books')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'iPhone 13 128GB' })).toBeInTheDocument();
    expect(screen.getByText('Good · Qty 1 · NPR 62,000 each')).toBeInTheDocument();
    expect(screen.getByText('Call before delivery.')).toBeInTheDocument();
    expect(screen.getByText('Baneshwor Height')).toBeInTheDocument();
    expect(screen.getAllByText('Cash on Delivery').length).toBeGreaterThan(0);
    expect(screen.getByText(/COD-ORD-2026-0001/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Track your order' })).toBeInTheDocument();
    expect(screen.getAllByText('Order placed').length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Cancel order' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Open dispute' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Confirm delivery' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Request return' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Write a review/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Pay now' })).not.toBeInTheDocument();
  });

  it('shows a success banner for a just-placed online order and offers Pay now', async () => {
    customerService.getOrder.mockResolvedValue(onlinePendingOrder);
    renderOrderDetail({
      pathname: '/account/orders/order-2',
      state: { justPlaced: true, paymentDue: true },
    });

    expect(await screen.findByText('Order placed successfully')).toBeInTheDocument();
    expect(
      screen.getByText(
        'Complete your online payment below so the seller can process your order.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pay now' })).toBeEnabled();
    expect(screen.getAllByText('Payment pending').length).toBeGreaterThan(0);
  });

  it('cancels an eligible order with an optional reason and updates the order', async () => {
    const user = userEvent.setup();
    customerService.getOrder.mockResolvedValue(codOrder);
    customerService.cancelOrder.mockResolvedValue({
      ...codOrder,
      status: 'CANCELLED',
      cancelReason: 'Found a better price',
      cancelledAt: '2026-02-02T10:00:00.000Z',
    });
    renderOrderDetail();
    await screen.findByRole('heading', { level: 1, name: 'ORD-2026-0001' });

    await user.click(screen.getByRole('button', { name: 'Cancel order' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('heading', { name: 'Cancel this order?' })).toBeInTheDocument();
    expect(customerService.cancelOrder).not.toHaveBeenCalled();

    await user.type(within(dialog).getByLabelText(/Reason for cancelling/), 'Found a better price');
    await user.click(within(dialog).getByRole('button', { name: 'Cancel order' }));

    await waitFor(() =>
      expect(customerService.cancelOrder).toHaveBeenCalledWith('order-1', 'Found a better price'),
    );
    expect(await screen.findByText('Your order has been cancelled.')).toBeInTheDocument();
    expect((await screen.findAllByText('Cancelled')).length).toBeGreaterThan(0);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cancel order' })).not.toBeInTheDocument();
  });

  it('confirms delivery for a shipped order after confirmation', async () => {
    const user = userEvent.setup();
    customerService.getOrder.mockResolvedValue(shippedCodOrder);
    customerService.confirmOrderDelivery.mockResolvedValue(deliveredOrder);
    renderOrderDetail('/account/orders/order-4');
    await screen.findByRole('heading', { level: 1, name: 'ORD-2026-0004' });

    expect(screen.getByRole('button', { name: 'Confirm delivery' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cancel order' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Confirm delivery' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/marks the order as paid/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Confirm delivery' }));

    await waitFor(() => expect(customerService.confirmOrderDelivery).toHaveBeenCalledWith('order-4'));
    expect(await screen.findByText('Delivery confirmed. Thank you!')).toBeInTheDocument();
    expect((await screen.findAllByText('Delivered')).length).toBeGreaterThan(0);
  });

  it('requests a return for a delivered order, validates the reason, and hides it outside the window', async () => {
    const user = userEvent.setup();
    const recent = recentDeliveredOrder(1);
    customerService.getOrder.mockResolvedValue(recent);
    customerService.requestOrderReturn.mockResolvedValue({ ...recent, status: 'RETURN_REQUESTED' });
    renderOrderDetail('/account/orders/order-5');
    await screen.findByRole('heading', { level: 1, name: 'ORD-2026-0005' });

    const requestReturn = await screen.findByRole('button', { name: 'Request return' });
    expect(screen.getByRole('button', { name: 'Write a review for iPhone 13 128GB' })).toBeInTheDocument();
    await user.click(requestReturn);

    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Request return' }));
    expect(await within(dialog).findByText('Please write at least 5 characters.')).toBeInTheDocument();
    expect(customerService.requestOrderReturn).not.toHaveBeenCalled();

    await user.type(within(dialog).getByLabelText(/Why are you returning this order/), 'Item is cracked');
    await user.click(within(dialog).getByRole('button', { name: 'Request return' }));

    await waitFor(() =>
      expect(customerService.requestOrderReturn).toHaveBeenCalledWith('order-5', 'Item is cracked'),
    );
    expect(await screen.findByText('Your return request has been sent to the seller.')).toBeInTheDocument();
    expect(await screen.findByText('Return requested')).toBeInTheDocument();
  });

  it('hides the return action once the return window has expired', async () => {
    customerService.getOrder.mockResolvedValue(recentDeliveredOrder(10));
    renderOrderDetail('/account/orders/order-5');
    await screen.findByRole('heading', { level: 1, name: 'ORD-2026-0005' });

    expect(screen.queryByRole('button', { name: 'Request return' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Open dispute' })).toBeInTheDocument();
  });

  it('opens a dispute with a validated reason', async () => {
    const user = userEvent.setup();
    customerService.getOrder.mockResolvedValue(codOrder);
    customerService.disputeOrder.mockResolvedValue({ ...codOrder, status: 'DISPUTED' });
    renderOrderDetail();
    await screen.findByRole('heading', { level: 1, name: 'ORD-2026-0001' });

    await user.click(screen.getByRole('button', { name: 'Open dispute' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText(/What went wrong/), 'No');
    await user.click(within(dialog).getByRole('button', { name: 'Open dispute' }));
    expect(await within(dialog).findByText('Please write at least 3 characters.')).toBeInTheDocument();
    expect(customerService.disputeOrder).not.toHaveBeenCalled();

    await user.type(within(dialog).getByLabelText(/What went wrong/), ' seller never replied');
    await user.click(within(dialog).getByRole('button', { name: 'Open dispute' }));

    await waitFor(() =>
      expect(customerService.disputeOrder).toHaveBeenCalledWith(
        'order-1',
        'No seller never replied',
      ),
    );
    expect(await screen.findByText('Your dispute has been submitted.')).toBeInTheDocument();
    expect(await screen.findByText('Disputed')).toBeInTheDocument();
  });

  it('shows refund status for a cancelled paid order and no actions', async () => {
    customerService.getOrder.mockResolvedValue(cancelledPaidOrder);
    renderOrderDetail('/account/orders/order-6');
    await screen.findByRole('heading', { level: 1, name: 'ORD-2026-0006' });

    const refunds = screen.getByRole('heading', { name: 'Refund status' }).closest('section');
    expect(within(refunds).getByText('Pending review')).toBeInTheDocument();
    expect(within(refunds).getByText('Order cancelled')).toBeInTheDocument();
    expect(within(refunds).getByText(/Waiting for an admin to review/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cancel order' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Open dispute' })).not.toBeInTheDocument();
    expect(screen.getByText('Cancelled by buyer')).toBeInTheDocument();
  });

  it('initiates an online payment and redirects to the sandbox checkout link', async () => {
    const user = userEvent.setup();
    customerService.getOrder.mockResolvedValue(onlinePendingOrder);
    customerService.initiateOnlinePayment.mockResolvedValue({
      id: 'payment-2',
      status: 'PENDING',
      reused: false,
      redirectUrl: 'http://localhost:4000/pay/checkout?reference=SBXPAY-ABC123',
    });
    renderOrderDetail('/account/orders/order-2');
    await screen.findByRole('heading', { level: 1, name: 'ORD-2026-0002' });

    await user.click(screen.getByRole('button', { name: 'Pay now' }));

    await waitFor(() => expect(customerService.initiateOnlinePayment).toHaveBeenCalledWith('order-2'));
    await waitFor(() =>
      expect(navigateToExternal).toHaveBeenCalledWith(
        'http://localhost:4000/pay/checkout?reference=SBXPAY-ABC123',
      ),
    );
    expect(screen.getByRole('button', { name: /Opening secure checkout/ })).toBeDisabled();
  });

  it('handles a duplicate in-flight payment request and payment already paid', async () => {
    const user = userEvent.setup();
    customerService.getOrder.mockResolvedValue(onlinePendingOrder);
    customerService.initiateOnlinePayment
      .mockRejectedValueOnce({
        response: {
          status: 409,
          data: {
            code: 'PAYMENT_INITIATION_IN_PROGRESS',
            message: 'A payment session for this order is already being initiated',
          },
        },
      })
      .mockRejectedValueOnce({
        response: {
          status: 409,
          data: { code: 'ORDER_ALREADY_PAID', message: 'This order has already been paid' },
        },
      });
    renderOrderDetail('/account/orders/order-2');
    await screen.findByRole('heading', { level: 1, name: 'ORD-2026-0002' });

    await user.click(screen.getByRole('button', { name: 'Pay now' }));
    expect(
      await screen.findByText(/A payment session is already being started for this order/),
    ).toBeInTheDocument();
    expect(navigateToExternal).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Pay now' })).toBeEnabled());

    const callsBefore = customerService.getOrder.mock.calls.length;
    await user.click(screen.getByRole('button', { name: 'Pay now' }));
    expect(await screen.findByText('This order is already paid.')).toBeInTheDocument();
    await waitFor(() =>
      expect(customerService.getOrder.mock.calls.length).toBeGreaterThan(callsBefore),
    );
  });

  it('shows a failed payment reason and allows a retry', async () => {
    customerService.getOrder.mockResolvedValue(onlineFailedOrder);
    renderOrderDetail('/account/orders/order-3?payment=failed');
    await screen.findByRole('heading', { level: 1, name: 'ORD-2026-0003' });

    expect(await screen.findByText('Last payment attempt failed')).toBeInTheDocument();
    expect(screen.getAllByText('Payment failed').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText(/Payment declined in sandbox checkout/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole('button', { name: 'Retry payment' })).toBeEnabled();
  });

  it('shows the webhook-confirmed payment banner after returning from the gateway', async () => {
    customerService.getOrder.mockResolvedValue({
      ...onlinePendingOrder,
      paymentStatus: 'PAID',
      payments: [
        {
          ...onlinePendingOrder.payments[0],
          status: 'PAID',
          paidAt: '2026-02-02T10:05:00.000Z',
        },
      ],
    });
    renderOrderDetail('/account/orders/order-2?payment=success');
    await screen.findByRole('heading', { level: 1, name: 'ORD-2026-0002' });

    expect(screen.getByText('Payment received')).toBeInTheDocument();
    expect(
      screen.getByText('Your payment was confirmed by the server. The seller can now process your order.'),
    ).toBeInTheDocument();
    expect(screen.getByText(/Payment confirmed by the server/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Pay now' })).not.toBeInTheDocument();
  });

  it('submits a review for a delivered item and shows its moderation status', async () => {
    const user = userEvent.setup();
    customerService.getOrder.mockResolvedValue(recentDeliveredOrder(1));
    customerService.createReview.mockResolvedValue({
      id: 'review-1',
      productId: 'product-1',
      orderItemId: 'order-item-1',
      rating: 5,
      comment: 'Fantastic condition',
      status: 'PENDING',
      createdAt: '2026-02-05T10:00:00.000Z',
    });
    renderOrderDetail('/account/orders/order-5');
    await screen.findByRole('heading', { level: 1, name: 'ORD-2026-0005' });

    await user.click(screen.getByRole('button', { name: 'Write a review for iPhone 13 128GB' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Submit review' }));
    expect(await within(dialog).findByText('Choose a rating from 1 to 5')).toBeInTheDocument();
    expect(customerService.createReview).not.toHaveBeenCalled();

    await user.click(within(dialog).getByRole('button', { name: 'Rate 5 stars' }));
    await user.type(within(dialog).getByLabelText(/Your review/), 'Fantastic condition');
    await user.click(within(dialog).getByRole('button', { name: 'Submit review' }));

    await waitFor(() =>
      expect(customerService.createReview).toHaveBeenCalledWith({
        orderItemId: 'order-item-1',
        rating: 5,
        comment: 'Fantastic condition',
      }),
    );
    expect(
      await screen.findByText('Review submitted. It will appear on the product page after moderation.'),
    ).toBeInTheDocument();
    expect(await screen.findByText('Awaiting moderation')).toBeInTheDocument();
    expect(screen.getByText('Fantastic condition')).toBeInTheDocument();
    expect(
      screen.getByText(/Your review is waiting for moderation/),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Write a review/ })).not.toBeInTheDocument();
  });

  it('handles duplicate review errors by refreshing the order and closing the modal', async () => {
    const user = userEvent.setup();
    customerService.getOrder
      .mockResolvedValueOnce(recentDeliveredOrder(1))
      .mockResolvedValueOnce(reviewedDeliveredOrder);
    customerService.createReview.mockRejectedValue({
      response: {
        status: 409,
        data: { code: 'ALREADY_REVIEWED', message: 'You have already reviewed this purchase' },
      },
    });
    renderOrderDetail('/account/orders/order-5');
    await screen.findByRole('heading', { level: 1, name: 'ORD-2026-0005' });

    await user.click(screen.getByRole('button', { name: 'Write a review for iPhone 13 128GB' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Rate 4 stars' }));
    await user.click(within(dialog).getByRole('button', { name: 'Submit review' }));

    expect(await screen.findByText('You have already reviewed this purchase')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await screen.findByText('Awaiting moderation')).toBeInTheDocument();
    expect(customerService.getOrder).toHaveBeenCalledTimes(2);
  });

  it('shows existing review status and hides the review form when already reviewed', async () => {
    customerService.getOrder.mockResolvedValue(reviewedDeliveredOrder);
    renderOrderDetail('/account/orders/order-5');
    await screen.findByRole('heading', { level: 1, name: 'ORD-2026-0005' });

    expect(screen.getByText('Awaiting moderation')).toBeInTheDocument();
    expect(screen.getByText('Great item, smooth handover.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Write a review/ })).not.toBeInTheDocument();
  });

  it('shows a not-found state for orders that do not belong to the customer', async () => {
    customerService.getOrder.mockRejectedValue({
      response: { status: 404, data: { message: 'Order not found' } },
    });
    renderOrderDetail('/account/orders/someone-elses-order');

    expect(await screen.findByText('Order not found')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to my orders' })).toHaveAttribute(
      'href',
      '/account/orders',
    );
  });

  it('refreshes the order when a realtime status event arrives for this order', async () => {
    customerService.getOrder
      .mockResolvedValueOnce(codOrder)
      .mockResolvedValueOnce(shippedCodOrder);
    renderOrderDetail();
    await screen.findByRole('heading', { level: 1, name: 'ORD-2026-0001' });
    expect(customerService.getOrder).toHaveBeenCalledTimes(1);

    // An event for another order is ignored.
    emitRealtime('order:status-updated', { orderId: 'other-order', status: 'SHIPPED' });
    expect(customerService.getOrder).toHaveBeenCalledTimes(1);

    emitRealtime('order:status-updated', { orderId: 'order-1', status: 'SHIPPED' });
    await waitFor(() => expect(customerService.getOrder).toHaveBeenCalledTimes(2));
    expect(await screen.findByRole('button', { name: 'Confirm delivery' })).toBeInTheDocument();
  });
});
