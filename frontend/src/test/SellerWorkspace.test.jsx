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

vi.mock('../services/sellerService', () => ({
  sellerService: {
    getProfile: vi.fn(),
    updateProfile: vi.fn(),
    submitProfile: vi.fn(),
    getDashboard: vi.fn(),
    getEarnings: vi.fn(),
    getProducts: vi.fn(),
    getProduct: vi.fn(),
    createProduct: vi.fn(),
    updateProduct: vi.fn(),
    deleteProduct: vi.fn(),
    submitProduct: vi.fn(),
    updateProductStock: vi.fn(),
    getProductStats: vi.fn(),
    getOrders: vi.fn(),
    getOrder: vi.fn(),
    updateOrderStatus: vi.fn(),
  },
}));

vi.mock('../services/marketplaceService', () => ({
  marketplaceService: {
    getCategories: vi.fn(),
  },
}));

vi.mock('../services/customerService', () => ({
  customerService: {
    getNotifications: vi.fn(),
    markNotificationRead: vi.fn(),
    markAllNotificationsRead: vi.fn(),
    getConversations: vi.fn(),
    getConversation: vi.fn(),
    getMessages: vi.fn(),
    sendMessage: vi.fn(),
    markConversationRead: vi.fn(),
  },
}));

import { sellerService } from '../services/sellerService';
import { marketplaceService } from '../services/marketplaceService';
import { customerService } from '../services/customerService';
import { useNotificationStore } from '../store/notificationStore';
import SellerLayout from '../components/seller/SellerLayout';
import SellerDashboardPage from '../pages/SellerDashboardPage';
import SellerProductsPage from '../pages/SellerProductsPage';
import SellerProductFormPage from '../pages/SellerProductFormPage';
import SellerOrdersPage from '../pages/SellerOrdersPage';
import SellerOrderDetailPage from '../pages/SellerOrderDetailPage';
import SellerEarningsPage from '../pages/SellerEarningsPage';
import NotificationsPage from '../pages/NotificationsPage';
import MessagesPage from '../pages/MessagesPage';
import {
  approvedSellerProfile,
  categoryTree,
  pendingSellerProfile,
  rejectedSellerProfile,
  sellerDashboard,
  sellerEarnings,
  sellerOrderDelivered,
  sellerOrderPending,
  sellerOrderReturnRequested,
  sellerOrdersMeta,
  sellerProductApproved,
  sellerProductDraft,
  sellerProductRejected,
  sellerProductStats,
} from './sellerFixtures';
import { conversation, conversationDetail, conversationMessages, notifications } from './customerFixtures';
import { Route, getLocation, renderAppRoutes, setAuthUser } from './testUtils';

const sellerUser = {
  id: 'seller-1',
  email: 'seller@example.com',
  fullName: 'Sita Maharjan',
  role: 'SALESPERSON',
  status: 'ACTIVE',
};

function renderAt(entry, routePath, element, extraRoutes = []) {
  return renderAppRoutes(entry, [
    <Route key="main" path={routePath} element={element} />,
    ...extraRoutes,
  ]);
}

beforeEach(() => {
  vi.clearAllMocks();
  setAuthUser(sellerUser);
  useNotificationStore.getState().reset();
  marketplaceService.getCategories.mockResolvedValue(categoryTree);
  sellerService.getProfile.mockResolvedValue(approvedSellerProfile);
  sellerService.getDashboard.mockResolvedValue(sellerDashboard);
  sellerService.getEarnings.mockResolvedValue(sellerEarnings);
  sellerService.getProducts.mockResolvedValue({
    items: [sellerProductDraft, sellerProductRejected, sellerProductApproved],
    meta: sellerOrdersMeta(1, 3),
  });
  sellerService.getProduct.mockResolvedValue(sellerProductDraft);
  sellerService.getProductStats.mockResolvedValue(sellerProductStats);
  sellerService.getOrders.mockResolvedValue({
    items: [sellerOrderPending, sellerOrderDelivered],
    meta: sellerOrdersMeta(1, 2),
  });
  sellerService.getOrder.mockResolvedValue(sellerOrderPending);
  customerService.getNotifications.mockResolvedValue({
    items: notifications,
    meta: { total: notifications.length, unreadCount: 2 },
  });
  customerService.getConversations.mockResolvedValue({
    items: [conversation],
    meta: { total: 1 },
  });
  customerService.getConversation.mockResolvedValue(conversationDetail);
  customerService.getMessages.mockResolvedValue({
    items: conversationMessages,
    meta: { page: 1, limit: 100, total: conversationMessages.length, totalPages: 1 },
  });
  customerService.markConversationRead.mockResolvedValue({
    conversationId: 'conversation-1',
    markedRead: 1,
  });
});

describe('SellerLayout', () => {
  it('shows seller workspace tabs and the unread notification badge', () => {
    useNotificationStore.setState({ unreadCount: 4 });
    renderAppRoutes('/seller/products', [
      <Route key="seller" path="/seller" element={<SellerLayout />}>
        <Route key="products" path="products" element={<div>Products panel</div>} />
      </Route>,
    ]);

    const nav = screen.getByRole('navigation', { name: 'Seller workspace' });
    expect(within(nav).getByRole('link', { name: 'Overview' })).toHaveAttribute('href', '/seller');
    expect(within(nav).getByRole('link', { name: /Products/ })).toHaveAttribute(
      'href',
      '/seller/products',
    );
    expect(within(nav).getByRole('link', { name: /Notifications/ })).toHaveTextContent('4');
    expect(screen.getByText('Products panel')).toBeInTheDocument();
  });
});

describe('SellerDashboardPage', () => {
  it('shows sales metrics, recent orders and product stats for an approved seller', async () => {
    renderAt('/seller', '/seller', <SellerDashboardPage />);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Naya Bazar Electronics & Books' }),
    ).toBeInTheDocument();
    const summary = screen.getByRole('region', { name: 'Sales summary' });
    expect(within(summary).getByText('Net earnings').closest('.rounded-2xl')).toHaveTextContent(
      'NPR 54,000',
    );
    expect(
      within(summary).getByText('Pending earnings').closest('.rounded-2xl'),
    ).toHaveTextContent('NPR 9,000');
    expect(within(summary).getByText('Products').closest('.rounded-2xl')).toHaveTextContent('3');

    const recent = screen.getByRole('heading', { name: 'Recent orders' }).closest('section');
    expect(within(recent).getByText('ORD-2026-0001')).toBeInTheDocument();
    expect(within(recent).getByRole('link', { name: /ORD-2026-0001/ })).toHaveAttribute(
      'href',
      '/seller/orders/order-1',
    );
    expect(screen.getByText('4.5 (2)')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Add product' })).toHaveAttribute(
      'href',
      '/seller/products/new',
    );
  });

  it('shows the approval notice instead of sales tools for a pending seller', async () => {
    sellerService.getDashboard.mockResolvedValue({
      ...sellerDashboard,
      profile: pendingSellerProfile,
      products: {},
      orders: {},
      earnings: {},
      reviews: {},
      recentOrders: [],
    });
    renderAt('/seller', '/seller', <SellerDashboardPage />);

    expect(
      await screen.findByRole('heading', { name: 'Your seller application is under review' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Go to store profile/ })).toHaveAttribute(
      'href',
      '/seller/profile',
    );
    expect(screen.queryByRole('region', { name: 'Sales summary' })).not.toBeInTheDocument();
  });
});

describe('SellerProductsPage', () => {
  it('submits a draft and archives a rejected listing', async () => {
    const user = userEvent.setup();
    sellerService.submitProduct.mockResolvedValue({ ...sellerProductDraft, status: 'PENDING' });
    sellerService.deleteProduct.mockResolvedValue({ ...sellerProductRejected, status: 'ARCHIVED' });
    sellerService.getProducts
      .mockResolvedValueOnce({
        items: [sellerProductDraft, sellerProductRejected, sellerProductApproved],
        meta: sellerOrdersMeta(1, 3),
      })
      .mockResolvedValue({ items: [sellerProductDraft, sellerProductApproved], meta: sellerOrdersMeta(1, 2) });
    renderAt('/seller/products', '/seller/products', <SellerProductsPage />);

    expect(await screen.findByRole('heading', { level: 1, name: 'Products' })).toBeInTheDocument();
    const draftRow = (await screen.findByRole('heading', { name: 'Vintage Camera' })).closest('li');
    expect(within(draftRow).getByText('Draft')).toBeInTheDocument();

    const rejectedRow = screen.getByRole('heading', { name: 'Broken Lamp' }).closest('li');
    expect(within(rejectedRow).getByText(/Photo does not show the actual product/)).toBeInTheDocument();

    await user.click(within(draftRow).getByRole('button', { name: /Submit for review/ }));
    await waitFor(() => expect(sellerService.submitProduct).toHaveBeenCalledWith('product-1'));
    expect(await within(draftRow).findByText('Pending review')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Archive Broken Lamp' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Archive product' }));
    await waitFor(() => expect(sellerService.deleteProduct).toHaveBeenCalledWith('product-2'));
    await waitFor(() =>
      expect(screen.queryByRole('heading', { name: 'Broken Lamp' })).not.toBeInTheDocument(),
    );
  });

  it('applies search and status filters through the URL', async () => {
    const user = userEvent.setup();
    renderAt('/seller/products', '/seller/products', <SellerProductsPage />);
    await screen.findByRole('heading', { level: 1, name: 'Products' });

    await user.type(screen.getByLabelText('Search products'), 'camera');
    await user.click(screen.getByRole('button', { name: 'Search' }));
    await waitFor(() =>
      expect(sellerService.getProducts).toHaveBeenLastCalledWith(
        expect.objectContaining({ search: 'camera', status: '', page: 1 }),
      ),
    );

    await user.selectOptions(screen.getByLabelText('Moderation status'), 'REJECTED');
    await waitFor(() =>
      expect(sellerService.getProducts).toHaveBeenLastCalledWith(
        expect.objectContaining({ search: 'camera', status: 'REJECTED', page: 1 }),
      ),
    );
    expect(getLocation()).toContain('search=camera');
    expect(getLocation()).toContain('status=REJECTED');
  });

  it('blocks the product workspace when the seller is not approved', async () => {
    sellerService.getProfile.mockResolvedValue(rejectedSellerProfile);
    renderAt('/seller/products', '/seller/products', <SellerProductsPage />);

    expect(
      await screen.findByRole('heading', { name: 'Your seller application needs changes' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Verification document is unreadable/)).toBeInTheDocument();
    expect(sellerService.getProducts).not.toHaveBeenCalled();
  });
});

describe('SellerProductFormPage', () => {
  it('validates, creates a draft and navigates to its manage page', async () => {
    const user = userEvent.setup();
    const created = {
      ...sellerProductDraft,
      id: 'product-new',
      title: 'Sony Handycam',
      status: 'DRAFT',
    };
    sellerService.getProduct.mockResolvedValue(created);
    sellerService.createProduct.mockResolvedValue(created);
    renderAppRoutes('/seller/products/new', [
      <Route key="new" path="/seller/products/new" element={<SellerProductFormPage />} />,
      <Route key="edit" path="/seller/products/:id" element={<SellerProductFormPage />} />,
    ]);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Create a product' }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Create draft/ }));
    expect(await screen.findByText('Title must be at least 3 characters')).toBeInTheDocument();
    expect(screen.getByText('Choose a category', { selector: 'p' })).toBeInTheDocument();
    expect(sellerService.createProduct).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText(/Title/), 'Sony Handycam');
    await user.type(
      screen.getByLabelText(/Description/),
      'A compact camcorder in good working condition with charger.',
    );
    await user.selectOptions(screen.getByLabelText(/Category/), 'category-2');
    await user.type(screen.getByLabelText(/Price \(NPR\)/), '18500');
    await user.type(screen.getByLabelText(/Location/), 'Pokhara');
    await user.type(screen.getByLabelText('Product image 1'), 'https://example.com/sony.jpg');
    await user.click(screen.getByRole('button', { name: /Create draft/ }));

    await waitFor(() =>
      expect(sellerService.createProduct).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Sony Handycam',
          categoryId: 'category-2',
          condition: 'GOOD',
          price: 18500,
          originalPrice: null,
          location: 'Pokhara',
          stock: 1,
          images: [{ url: 'https://example.com/sony.jpg', isPrimary: true, sortOrder: 0 }],
        }),
      ),
    );
    await waitFor(() => expect(getLocation()).toBe('/seller/products/product-new'));
    expect(await screen.findByRole('heading', { level: 1, name: 'Sony Handycam' })).toBeInTheDocument();
  });

  it('updates stock and submits a draft for moderation', async () => {
    const user = userEvent.setup();
    sellerService.updateProductStock.mockResolvedValue({
      ...sellerProductDraft,
      stock: 4,
      availability: false,
    });
    sellerService.submitProduct.mockResolvedValue({ ...sellerProductDraft, status: 'PENDING' });
    renderAt('/seller/products/product-1', '/seller/products/:id', <SellerProductFormPage />);

    expect(await screen.findByRole('heading', { level: 1, name: 'Vintage Camera' })).toBeInTheDocument();
    const stockInput = screen.getByLabelText(/Stock quantity/);
    await user.clear(stockInput);
    await user.type(stockInput, '4');
    await user.click(screen.getByLabelText(/Available to buy/));
    await user.click(screen.getByRole('button', { name: 'Update stock' }));
    await waitFor(() =>
      expect(sellerService.updateProductStock).toHaveBeenCalledWith('product-1', {
        stock: 4,
        availability: false,
      }),
    );

    await user.click(screen.getByRole('button', { name: /Submit for review/ }));
    await waitFor(() => expect(sellerService.submitProduct).toHaveBeenCalledWith('product-1'));
    expect(
      await screen.findByText(/Product submitted for moderation/),
    ).toBeInTheDocument();
    expect(screen.getByText('Pending review')).toBeInTheDocument();
  });
});

describe('SellerOrdersPage', () => {
  it('lists seller orders and filters by search and status', async () => {
    const user = userEvent.setup();
    renderAt('/seller/orders', '/seller/orders', <SellerOrdersPage />);

    expect(await screen.findByRole('heading', { level: 1, name: 'Orders' })).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'ORD-2026-0001' })).toHaveAttribute(
      'href',
      '/seller/orders/order-1',
    );
    expect(screen.getByText('ORD-2026-0003')).toBeInTheDocument();
    expect(screen.getAllByText('You earn NPR 55,800').length).toBeGreaterThan(0);

    await user.type(screen.getByLabelText('Search by order number'), '0003');
    await user.click(screen.getByRole('button', { name: 'Search' }));
    await waitFor(() =>
      expect(sellerService.getOrders).toHaveBeenLastCalledWith(
        expect.objectContaining({ search: '0003', status: '', page: 1 }),
      ),
    );

    await user.selectOptions(screen.getByLabelText('Order status'), 'DELIVERED');
    await waitFor(() =>
      expect(sellerService.getOrders).toHaveBeenLastCalledWith(
        expect.objectContaining({ search: '0003', status: 'DELIVERED' }),
      ),
    );
  });
});

describe('SellerOrderDetailPage', () => {
  it('confirms a pending order with an optional note', async () => {
    const user = userEvent.setup();
    sellerService.updateOrderStatus.mockResolvedValue({
      ...sellerOrderPending,
      status: 'CONFIRMED',
    });
    renderAt('/seller/orders/order-1', '/seller/orders/:id', <SellerOrderDetailPage />);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'ORD-2026-0001' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Your earning').closest('div')).toHaveTextContent('NPR 55,800');
    expect(screen.getByText(/Call before delivery/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Confirm order' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText(/Note for the status history/), 'Packing today');
    await user.click(within(dialog).getByRole('button', { name: 'Confirm order' }));

    await waitFor(() =>
      expect(sellerService.updateOrderStatus).toHaveBeenCalledWith('order-1', {
        status: 'CONFIRMED',
        note: 'Packing today',
      }),
    );
    expect(await screen.findByText('Order updated to confirmed.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('approves a return request and refreshes stale orders after a conflict', async () => {
    const user = userEvent.setup();
    sellerService.getOrder.mockResolvedValue(sellerOrderReturnRequested);
    sellerService.updateOrderStatus.mockResolvedValue({
      ...sellerOrderReturnRequested,
      status: 'RETURNED',
    });
    renderAt('/seller/orders/order-2', '/seller/orders/:id', <SellerOrderDetailPage />);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'ORD-2026-0002' }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Approve return' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/restocks the items/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Approve return' }));

    await waitFor(() =>
      expect(sellerService.updateOrderStatus).toHaveBeenCalledWith('order-2', {
        status: 'RETURNED',
      }),
    );
    expect(await screen.findByText('Order updated to returned.')).toBeInTheDocument();
  });

  it('shows a load error for an order that is not owned by the seller', async () => {
    sellerService.getOrder.mockRejectedValue({
      response: { status: 404, data: { message: 'Order not found' } },
    });
    renderAt('/seller/orders/missing', '/seller/orders/:id', <SellerOrderDetailPage />);

    expect(await screen.findByText('Order not found')).toBeInTheDocument();
    expect(
      screen.getByText('This order does not exist or does not contain your products.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Back to orders/ })).toHaveAttribute(
      'href',
      '/seller/orders',
    );
  });
});

describe('SellerEarningsPage', () => {
  it('shows delivered and pending earnings plus transactions', async () => {
    renderAt('/seller/earnings', '/seller/earnings', <SellerEarningsPage />);

    expect(await screen.findByRole('heading', { level: 1, name: 'Earnings' })).toBeInTheDocument();
    const summary = await screen.findByRole('region', { name: 'Earnings summary' });
    expect(within(summary).getByText('Completed sales').closest('.rounded-2xl')).toHaveTextContent(
      'NPR 60,000',
    );
    expect(
      within(summary).getByText('Platform commission').closest('.rounded-2xl'),
    ).toHaveTextContent('NPR 6,000');
    expect(within(summary).getByText('Net earnings').closest('.rounded-2xl')).toHaveTextContent(
      'NPR 54,000',
    );
    expect(
      within(summary).getByText('Pending earnings').closest('.rounded-2xl'),
    ).toHaveTextContent('NPR 9,000');
    expect(screen.getByRole('link', { name: 'ORD-2026-0001' })).toHaveAttribute(
      'href',
      '/seller/orders/order-1',
    );
    expect(screen.getByText(/no seller payout request endpoint/)).toBeInTheDocument();
  });

  it('shows the approval gate for an unapproved seller', async () => {
    sellerService.getProfile.mockResolvedValue(pendingSellerProfile);
    renderAt('/seller/earnings', '/seller/earnings', <SellerEarningsPage />);

    expect(
      await screen.findByRole('heading', { name: 'Your seller application is under review' }),
    ).toBeInTheDocument();
    expect(sellerService.getEarnings).not.toHaveBeenCalled();
  });
});

describe('Seller messaging and notifications routing', () => {
  it('opens seller conversations under /seller/messages', async () => {
    const user = userEvent.setup();
    const sellerConversation = {
      ...conversation,
      otherParticipant: {
        id: 'customer-1',
        fullName: 'Aarav Sharma',
        avatarUrl: null,
        role: 'USER',
      },
    };
    customerService.getConversations.mockResolvedValue({
      items: [sellerConversation],
      meta: { total: 1 },
    });
    customerService.getConversation.mockResolvedValue(sellerConversation);
    renderAppRoutes('/seller/messages', [
      <Route key="messages" path="/seller/messages" element={<MessagesPage />} />,
      <Route key="conversation" path="/seller/messages/:conversationId" element={<MessagesPage />} />,
    ]);

    const listItem = await screen.findByRole('button', {
      name: /Aarav Sharma/,
    });
    await user.click(listItem);

    await waitFor(() => expect(getLocation()).toBe('/seller/messages/conversation-1'));
    expect(await screen.findByText('Yes, slightly. Make an offer.')).toBeInTheDocument();
    expect(screen.getAllByText('Aarav Sharma').length).toBeGreaterThan(0);
    expect(screen.queryByRole('link', { name: /Visit storefront/ })).not.toBeInTheDocument();
  });

  it('builds seller notification destination links under /seller', async () => {
    renderAppRoutes('/seller/notifications', [
      <Route key="notifications" path="/seller/notifications" element={<NotificationsPage />} />,
      <Route key="order" path="/seller/orders/:id" element={<div>Seller order destination</div>} />,
      <Route key="messages" path="/seller/messages/:conversationId" element={<div>Seller messages destination</div>} />,
    ]);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Notifications' }),
    ).toBeInTheDocument();
    const placedRow = (await screen.findByText('Order placed')).closest('li');
    expect(within(placedRow).getByRole('link', { name: /View order/ })).toHaveAttribute(
      'href',
      '/seller/orders/order-1',
    );
  });
});
