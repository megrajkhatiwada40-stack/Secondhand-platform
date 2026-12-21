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

vi.mock('../services/adminService', () => ({
  adminService: {
    getStats: vi.fn(),
    getUsers: vi.fn(),
    getUser: vi.fn(),
    updateUserStatus: vi.fn(),
    getSalespeople: vi.fn(),
    getSalesperson: vi.fn(),
    approveSalesperson: vi.fn(),
    rejectSalesperson: vi.fn(),
    suspendSalesperson: vi.fn(),
    reactivateSalesperson: vi.fn(),
    getProducts: vi.fn(),
    getProduct: vi.fn(),
    approveProduct: vi.fn(),
    rejectProduct: vi.fn(),
    hideProduct: vi.fn(),
    unhideProduct: vi.fn(),
    deleteProduct: vi.fn(),
    getCategories: vi.fn(),
    createCategory: vi.fn(),
    updateCategory: vi.fn(),
    deleteCategory: vi.fn(),
    getOrders: vi.fn(),
    getOrder: vi.fn(),
    updateOrderStatus: vi.fn(),
    getRefunds: vi.fn(),
    createRefund: vi.fn(),
    updateRefund: vi.fn(),
    getReviews: vi.fn(),
    moderateReview: vi.fn(),
    getReports: vi.fn(),
    updateReport: vi.fn(),
    getSettings: vi.fn(),
    updateSetting: vi.fn(),
    createAnnouncement: vi.fn(),
    getAuditLogs: vi.fn(),
  },
}));

vi.mock('../services/customerService', () => ({
  customerService: {
    getNotifications: vi.fn(),
    markNotificationRead: vi.fn(),
    markAllNotificationsRead: vi.fn(),
  },
}));

import { adminService } from '../services/adminService';
import { customerService } from '../services/customerService';
import { useNotificationStore } from '../store/notificationStore';
import AdminLayout from '../components/admin/AdminLayout';
import AdminHomePage from '../pages/AdminHomePage';
import AdminUsersPage from '../pages/AdminUsersPage';
import AdminUserDetailPage from '../pages/AdminUserDetailPage';
import AdminSellersPage from '../pages/AdminSellersPage';
import AdminSellerDetailPage from '../pages/AdminSellerDetailPage';
import AdminProductsPage from '../pages/AdminProductsPage';
import AdminProductDetailPage from '../pages/AdminProductDetailPage';
import AdminOrdersPage from '../pages/AdminOrdersPage';
import AdminOrderDetailPage from '../pages/AdminOrderDetailPage';
import AdminRefundsPage from '../pages/AdminRefundsPage';
import AdminCategoriesPage from '../pages/AdminCategoriesPage';
import AdminReviewsPage from '../pages/AdminReviewsPage';
import AdminReportsPage from '../pages/AdminReportsPage';
import AdminSettingsPage from '../pages/AdminSettingsPage';
import AdminAnalyticsPage from '../pages/AdminAnalyticsPage';
import AdminAuditLogsPage from '../pages/AdminAuditLogsPage';
import NotificationsPage from '../pages/NotificationsPage';
import NotificationRow, { getNotificationLink } from '../components/customer/NotificationRow';
import {
  adminAnalyticsOrders,
  adminAnalyticsProducts,
  adminAuditEntries,
  adminCategoryTree,
  adminMeta,
  adminNotifications,
  adminOrder,
  adminOrders,
  adminProduct,
  adminProducts,
  adminRefundApproved,
  adminRefundPending,
  adminRefunds,
  adminReportOpen,
  adminReportResolved,
  adminReports,
  adminReviewApproved,
  adminReviewPending,
  adminReviews,
  adminSellerApproved,
  adminSellerPending,
  adminSellers,
  adminSettings,
  adminStats,
  adminUser,
  adminUserDetail,
  adminUsers,
} from './adminFixtures';
import { Route, getLocation, renderAppRoutes, setAuthUser } from './testUtils';

function renderAt(entry, path, element) {
  return renderAppRoutes(entry, [<Route key="page" path={path} element={element} />]);
}

beforeEach(() => {
  vi.clearAllMocks();
  setAuthUser(adminUser);
  useNotificationStore.getState().reset();

  adminService.getStats.mockResolvedValue(adminStats);
  adminService.getAuditLogs.mockResolvedValue({ items: adminAuditEntries, meta: adminMeta(1, 2) });
  adminService.getUsers.mockResolvedValue({ items: adminUsers, meta: adminMeta(1, 3) });
  adminService.getUser.mockResolvedValue(adminUserDetail);
  adminService.updateUserStatus.mockResolvedValue({ ...adminUserDetail, status: 'SUSPENDED' });
  adminService.getSalespeople.mockResolvedValue({ items: adminSellers, meta: adminMeta(1, 2) });
  adminService.getSalesperson.mockResolvedValue(adminSellerPending);
  adminService.approveSalesperson.mockResolvedValue({ ...adminSellerApproved, status: 'APPROVED' });
  adminService.rejectSalesperson.mockResolvedValue({ ...adminSellerPending, status: 'REJECTED' });
  adminService.suspendSalesperson.mockResolvedValue({ ...adminSellerApproved, status: 'SUSPENDED' });
  adminService.reactivateSalesperson.mockResolvedValue(adminSellerApproved);
  adminService.getProducts.mockResolvedValue({ items: adminProducts, meta: adminMeta(1, 3) });
  adminService.getProduct.mockResolvedValue(adminProduct);
  adminService.approveProduct.mockResolvedValue({ ...adminProduct, status: 'APPROVED' });
  adminService.rejectProduct.mockResolvedValue({ ...adminProduct, status: 'REJECTED' });
  adminService.hideProduct.mockResolvedValue({ ...adminProduct, isHidden: true });
  adminService.unhideProduct.mockResolvedValue(adminProduct);
  adminService.deleteProduct.mockResolvedValue({ ...adminProduct, status: 'ARCHIVED' });
  adminService.getCategories.mockResolvedValue(adminCategoryTree);
  adminService.createCategory.mockResolvedValue(adminCategoryTree[0]);
  adminService.updateCategory.mockResolvedValue(adminCategoryTree[0]);
  adminService.deleteCategory.mockResolvedValue({ deleted: true });
  adminService.getOrders.mockResolvedValue({ items: adminOrders, meta: adminMeta(1, 2) });
  adminService.getOrder.mockResolvedValue(adminOrder);
  adminService.updateOrderStatus.mockResolvedValue({ ...adminOrder, status: 'CANCELLED' });
  adminService.getRefunds.mockResolvedValue({ items: adminRefunds, meta: adminMeta(1, 2) });
  adminService.createRefund.mockResolvedValue(adminRefundPending);
  adminService.updateRefund.mockResolvedValue({ ...adminRefundPending, status: 'REJECTED' });
  adminService.getReviews.mockResolvedValue({ items: adminReviews, meta: adminMeta(1, 2) });
  adminService.moderateReview.mockResolvedValue({ ...adminReviewPending, status: 'REJECTED' });
  adminService.getReports.mockResolvedValue({ items: adminReports, meta: adminMeta(1, 2) });
  adminService.updateReport.mockResolvedValue({ ...adminReportOpen, status: 'RESOLVED' });
  adminService.getSettings.mockResolvedValue(adminSettings);
  adminService.updateSetting.mockImplementation((key, { value }) => ({
    ...adminSettings.find((setting) => setting.key === key),
    value,
  }));
  adminService.createAnnouncement.mockResolvedValue({ sent: 3, audience: 'ALL' });
  customerService.getNotifications.mockResolvedValue({
    items: adminNotifications,
    meta: { total: adminNotifications.length, unreadCount: 1 },
  });
});

describe('AdminWorkspace layout and overview', () => {
  it('shows every admin workspace tab and the unread notification badge', () => {
    useNotificationStore.setState({ unreadCount: 4 });
    renderAppRoutes('/admin/users', [
      <Route key="admin" path="/admin" element={<AdminLayout />}>
        <Route key="users" path="users" element={<div>Users panel</div>} />
      </Route>,
    ]);

    const nav = screen.getByRole('navigation', { name: 'Admin workspace' });
    expect(within(nav).getByRole('link', { name: 'Overview' })).toHaveAttribute('href', '/admin');
    expect(within(nav).getByRole('link', { name: /Sellers/ })).toHaveAttribute('href', '/admin/sellers');
    expect(within(nav).getByRole('link', { name: /Products/ })).toHaveAttribute('href', '/admin/products');
    expect(within(nav).getByRole('link', { name: /Notifications/ })).toHaveTextContent('4');
    expect(within(nav).getByRole('link', { name: 'Audit logs' })).toHaveAttribute(
      'href',
      '/admin/audit-logs',
    );
    expect(screen.getByText('Users panel')).toBeInTheDocument();
  });

  it('renders platform totals, recent orders, seller applications and audit activity', async () => {
    renderAt('/admin', '/admin', <AdminHomePage />);

    expect(await screen.findByRole('heading', { level: 1, name: 'Admin dashboard' })).toBeInTheDocument();
    const summary = screen.getByRole('region', { name: 'Platform summary' });
    expect(within(summary).getByText('NPR 62,000')).toBeInTheDocument();
    expect(within(summary).getByText('Orders').closest('.rounded-2xl')).toHaveTextContent('2');
    const orderLink = screen.getByRole('link', { name: /ORD-2026-0001/ });
    expect(orderLink).toHaveAttribute('href', '/admin/orders/order-1');
    expect(screen.getByRole('link', { name: /Sita Books/ })).toHaveAttribute(
      'href',
      '/admin/sellers/profile-2',
    );
    expect(screen.getByText('Rejected product')).toBeInTheDocument();
    expect(screen.getByText('Items need attention')).toBeInTheDocument();
  });
});

describe('Admin users', () => {
  it('updates the query string when searching users', async () => {
    const user = userEvent.setup();
    renderAt('/admin/users', '/admin/users', <AdminUsersPage />);

    expect(await screen.findByRole('heading', { level: 1, name: 'Users' })).toBeInTheDocument();
    expect(screen.getByText('Sita Maharjan')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Search users'), 'sita');
    await user.click(screen.getByRole('button', { name: 'Search' }));

    await waitFor(() => {
      expect(adminService.getUsers).toHaveBeenLastCalledWith({
        role: '',
        status: '',
        search: 'sita',
        page: 1,
        limit: 10,
      });
    });
    expect(getLocation()).toBe('/admin/users?search=sita');
  });

  it('shows a retryable error state for users', async () => {
    const user = userEvent.setup();
    adminService.getUsers
      .mockRejectedValueOnce(new Error('Network down'))
      .mockResolvedValueOnce({ items: adminUsers, meta: adminMeta(1, 3) });
    renderAt('/admin/users', '/admin/users', <AdminUsersPage />);

    expect(await screen.findByText('Network down')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Sita Maharjan')).toBeInTheDocument();
  });

  it('validates the suspension reason and suspends a user from the detail page', async () => {
    const user = userEvent.setup();
    renderAt('/admin/users/customer-1', '/admin/users/:id', <AdminUserDetailPage />);

    expect(await screen.findByRole('heading', { level: 1, name: 'Aarav Sharma' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Suspend account' }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Suspend account' }));
    expect(within(dialog).getByText(/at least 3 characters/)).toBeInTheDocument();
    expect(adminService.updateUserStatus).not.toHaveBeenCalled();

    await user.type(within(dialog).getByLabelText(/Reason/), 'Fraudulent orders');
    await user.click(within(dialog).getByRole('button', { name: 'Suspend account' }));
    await waitFor(() => {
      expect(adminService.updateUserStatus).toHaveBeenCalledWith('customer-1', {
        status: 'SUSPENDED',
        reason: 'Fraudulent orders',
      });
    });
  });
});

describe('Admin sellers', () => {
  it('filters sellers by application status', async () => {
    const user = userEvent.setup();
    renderAt('/admin/sellers', '/admin/sellers', <AdminSellersPage />);

    expect(await screen.findByRole('heading', { level: 1, name: 'Sellers' })).toBeInTheDocument();
    expect(screen.getByText('Sita Books')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Review seller' })[0]).toHaveAttribute(
      'href',
      '/admin/sellers/profile-2',
    );
    await user.selectOptions(screen.getByLabelText('Application status'), 'PENDING');
    await waitFor(() => {
      expect(adminService.getSalespeople).toHaveBeenLastCalledWith({
        status: 'PENDING',
        search: '',
        page: 1,
        limit: 10,
      });
    });
  });

  it('approves a pending seller with a custom commission rate', async () => {
    const user = userEvent.setup();
    renderAt('/admin/sellers/profile-2', '/admin/sellers/:id', <AdminSellerDetailPage />);

    expect(await screen.findByRole('heading', { level: 1, name: 'Sita Books' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Document 1/ })).toHaveAttribute(
      'href',
      'https://example.com/citizenship-front.jpg',
    );
    await user.click(screen.getByRole('button', { name: 'Approve application' }));
    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByLabelText(/Commission rate/), '0.15');
    await user.click(within(dialog).getByRole('button', { name: 'Approve application' }));

    await waitFor(() => {
      expect(adminService.approveSalesperson).toHaveBeenCalledWith('profile-2', { commissionRate: 0.15 });
    });
  });
});

describe('Admin catalog', () => {
  it('filters products by visibility and shows hidden/rejected information', async () => {
    const user = userEvent.setup();
    renderAt('/admin/products', '/admin/products', <AdminProductsPage />);

    expect(await screen.findByRole('heading', { level: 1, name: 'Products' })).toBeInTheDocument();
    const hiddenCard = screen.getByText('Hidden Speaker').closest('li');
    expect(within(hiddenCard).getByText('Hidden')).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Visibility'), 'hidden');
    await waitFor(() => {
      expect(adminService.getProducts).toHaveBeenLastCalledWith({
        status: '',
        isHidden: true,
        search: '',
        page: 1,
        limit: 10,
      });
    });
  });

  it('requires a rejection reason before moderating a product', async () => {
    const user = userEvent.setup();
    renderAt('/admin/products/product-1', '/admin/products/:id', <AdminProductDetailPage />);

    expect(await screen.findByRole('heading', { level: 1, name: 'Vintage Camera' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Naya Bazar Electronics & Books/ })).toHaveAttribute(
      'href',
      '/admin/users/seller-1',
    );
    await user.click(screen.getByRole('button', { name: 'Reject product' }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Reject product' }));
    expect(within(dialog).getByText(/at least 3 characters/)).toBeInTheDocument();
    expect(adminService.rejectProduct).not.toHaveBeenCalled();

    await user.type(within(dialog).getByLabelText(/Rejection reason/), 'Blurry listing photos');
    await user.click(within(dialog).getByRole('button', { name: 'Reject product' }));
    await waitFor(() => {
      expect(adminService.rejectProduct).toHaveBeenCalledWith('product-1', {
        reason: 'Blurry listing photos',
      });
    });
  });

  it('creates, toggles and deletes categories while excluding invalid parents', async () => {
    const user = userEvent.setup();
    renderAt('/admin/categories', '/admin/categories', <AdminCategoriesPage />);

    expect(await screen.findByRole('heading', { level: 1, name: 'Categories' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Edit Electronics' }));
    const editDialog = screen.getByRole('dialog');
    const parentSelect = within(editDialog).getByLabelText(/Parent category/);
    expect(within(parentSelect).queryByRole('option', { name: 'Electronics' })).not.toBeInTheDocument();
    expect(within(parentSelect).queryByRole('option', { name: 'Cameras' })).not.toBeInTheDocument();
    expect(within(parentSelect).getByRole('option', { name: 'Seasonal' })).toBeInTheDocument();
    await user.click(within(editDialog).getByRole('button', { name: 'Cancel' }));

    await user.click(screen.getByRole('button', { name: 'New category' }));
    const createDialog = screen.getByRole('dialog');
    await user.type(within(createDialog).getByLabelText(/Name/), 'Books');
    await user.click(within(createDialog).getByRole('button', { name: 'Create category' }));
    await waitFor(() => {
      expect(adminService.createCategory).toHaveBeenCalledWith({
        name: 'Books',
        description: null,
        imageUrl: null,
        parentId: null,
        isActive: true,
        sortOrder: 0,
      });
    });

    await user.click(screen.getByRole('button', { name: 'Deactivate Electronics' }));
    await waitFor(() => {
      expect(adminService.updateCategory).toHaveBeenCalledWith('category-1', { isActive: false });
    });

    await user.click(screen.getByRole('button', { name: 'Delete Seasonal' }));
    const deleteDialog = screen.getByRole('dialog');
    await user.click(within(deleteDialog).getByRole('button', { name: 'Delete category' }));
    await waitFor(() => {
      expect(adminService.deleteCategory).toHaveBeenCalledWith('category-3');
    });
  });
});

describe('Admin orders and refunds', () => {
  it('filters orders by status and payment status', async () => {
    const user = userEvent.setup();
    renderAt('/admin/orders', '/admin/orders', <AdminOrdersPage />);

    expect(await screen.findByRole('heading', { level: 1, name: 'Orders' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'ORD-2026-0001' })).toHaveAttribute(
      'href',
      '/admin/orders/order-1',
    );
    await user.selectOptions(screen.getByLabelText('Order status'), 'DELIVERED');
    await user.selectOptions(screen.getByLabelText('Payment status'), 'PAID');
    await waitFor(() => {
      expect(adminService.getOrders).toHaveBeenLastCalledWith({
        status: 'DELIVERED',
        paymentStatus: 'PAID',
        search: '',
        page: 1,
        limit: 10,
      });
    });
  });

  it('transitions an order and creates a refund request from the detail page', async () => {
    const user = userEvent.setup();
    renderAt('/admin/orders/order-1', '/admin/orders/:id', <AdminOrderDetailPage />);

    expect(await screen.findByRole('heading', { level: 1, name: 'ORD-2026-0001' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Aarav Sharma' })).toHaveAttribute(
      'href',
      '/admin/users/customer-1',
    );
    expect(screen.getByRole('link', { name: 'Naya Bazar Electronics & Books' })).toHaveAttribute(
      'href',
      '/admin/users/seller-1',
    );
    await user.click(screen.getByRole('button', { name: 'Cancel order' }));
    const orderDialog = screen.getByRole('dialog');
    await user.type(within(orderDialog).getByLabelText(/Note for the status history/), 'Buyer requested cancellation');
    await user.click(within(orderDialog).getByRole('button', { name: 'Cancel order' }));
    await waitFor(() => {
      expect(adminService.updateOrderStatus).toHaveBeenCalledWith('order-1', {
        status: 'CANCELLED',
        note: 'Buyer requested cancellation',
      });
    });

    await user.click(await screen.findByRole('button', { name: 'Create refund' }));
    const refundDialog = screen.getByRole('dialog');
    await user.type(within(refundDialog).getByLabelText(/Refund amount/), '5000');
    await user.type(within(refundDialog).getByLabelText(/Refund reason/), 'Damaged item');
    await user.click(within(refundDialog).getByRole('button', { name: 'Create refund request' }));
    await waitFor(() => {
      expect(adminService.createRefund).toHaveBeenCalledWith('order-1', {
        amount: 5000,
        reason: 'Damaged item',
      });
    });
  });

  it('validates refund rejection notes and submits the selected action', async () => {
    const user = userEvent.setup();
    renderAt('/admin/refunds', '/admin/refunds', <AdminRefundsPage />);

    expect(await screen.findByRole('heading', { level: 1, name: 'Refunds' })).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: 'Reject refund' })[0]);
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Reject refund' }));
    expect(within(dialog).getByText(/at least 3 characters/)).toBeInTheDocument();
    expect(adminService.updateRefund).not.toHaveBeenCalled();

    await user.type(within(dialog).getByLabelText(/Note/), 'Duplicate request');
    await user.click(within(dialog).getByRole('button', { name: 'Reject refund' }));
    await waitFor(() => {
      expect(adminService.updateRefund).toHaveBeenCalledWith('refund-1', {
        status: 'REJECTED',
        note: 'Duplicate request',
      });
    });
  });
});

describe('Admin community and reports', () => {
  it('validates review rejection reasons before moderating', async () => {
    const user = userEvent.setup();
    renderAt('/admin/reviews', '/admin/reviews', <AdminReviewsPage />);

    expect(await screen.findByRole('heading', { level: 1, name: 'Reviews' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Working Laptop' })).toHaveAttribute(
      'href',
      '/admin/products/product-2',
    );
    await user.click(screen.getAllByRole('button', { name: 'Reject review' })[0]);
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Reject review' }));
    expect(within(dialog).getByText(/at least 2 characters/)).toBeInTheDocument();
    expect(adminService.moderateReview).not.toHaveBeenCalled();

    await user.type(within(dialog).getByLabelText(/Rejection reason/), 'Spam content');
    await user.click(within(dialog).getByRole('button', { name: 'Reject review' }));
    await waitFor(() => {
      expect(adminService.moderateReview).toHaveBeenCalledWith('review-1', {
        status: 'REJECTED',
        reason: 'Spam content',
      });
    });
  });

  it('requires a resolution note for final report statuses and updates the report', async () => {
    const user = userEvent.setup();
    renderAt('/admin/reports', '/admin/reports', <AdminReportsPage />);

    expect(await screen.findByRole('heading', { level: 1, name: 'Reports' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open product' })).toHaveAttribute(
      'href',
      '/admin/products/product-1',
    );
    expect(screen.getByRole('link', { name: 'Open order' })).toHaveAttribute(
      'href',
      '/admin/orders/order-1',
    );
    expect(screen.getAllByRole('button', { name: 'Update handling' })).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'Update handling' }));
    const dialog = screen.getByRole('dialog');
    await user.selectOptions(within(dialog).getByLabelText(/New status/), 'RESOLVED');
    await user.click(within(dialog).getByRole('button', { name: 'Save report update' }));
    expect(within(dialog).getByText(/at least 3 characters/)).toBeInTheDocument();
    expect(adminService.updateReport).not.toHaveBeenCalled();

    await user.type(within(dialog).getByLabelText(/Resolution note/), 'Investigated with both parties');
    await user.click(within(dialog).getByRole('button', { name: 'Save report update' }));
    await waitFor(() => {
      expect(adminService.updateReport).toHaveBeenCalledWith('report-1', {
        status: 'RESOLVED',
        resolutionNote: 'Investigated with both parties',
      });
    });
  });
});

describe('Admin settings, analytics and audit logs', () => {
  it('validates setting edits, confirms maintenance mode and sends announcements', async () => {
    const user = userEvent.setup();
    renderAt('/admin/settings', '/admin/settings', <AdminSettingsPage />);

    expect(await screen.findByRole('heading', { level: 1, name: 'Settings' })).toBeInTheDocument();
    const commissionInput = screen.getByLabelText('Value', { selector: '#admin-setting-commission_rate' });
    const commissionCard = commissionInput.closest('.rounded-2xl');
    await user.clear(commissionInput);
    await user.type(commissionInput, '1.5');
    await user.click(within(commissionCard).getByRole('button', { name: 'Save setting' }));
    expect(within(commissionCard).getByRole('alert')).toHaveTextContent(/between 0 and 1/);
    expect(adminService.updateSetting).not.toHaveBeenCalled();

    await user.clear(commissionInput);
    await user.type(commissionInput, '0.12');
    await user.click(within(commissionCard).getByRole('button', { name: 'Save setting' }));
    await waitFor(() => {
      expect(adminService.updateSetting).toHaveBeenCalledWith('commission_rate', { value: 0.12 });
    });

    const maintenanceCheckbox = screen.getByLabelText('Enabled', {
      selector: '#admin-setting-maintenance_mode',
    });
    const maintenanceCard = maintenanceCheckbox.closest('.rounded-2xl');
    await user.click(maintenanceCheckbox);
    await user.click(within(maintenanceCard).getByRole('button', { name: 'Save setting' }));
    const confirmDialog = screen.getByRole('dialog');
    expect(within(confirmDialog).getByText('Enable maintenance mode?')).toBeInTheDocument();
    await user.click(within(confirmDialog).getByRole('button', { name: 'Enable maintenance mode' }));
    await waitFor(() => {
      expect(adminService.updateSetting).toHaveBeenCalledWith('maintenance_mode', { value: true });
    });

    await user.type(screen.getByLabelText(/Title/), 'Holiday hours');
    await user.type(screen.getByLabelText(/Message/), 'We will close early today.');
    await user.click(screen.getByRole('button', { name: 'Send announcement' }));
    await waitFor(() => {
      expect(adminService.createAnnouncement).toHaveBeenCalledWith({
        title: 'Holiday hours',
        body: 'We will close early today.',
        audience: 'ALL',
      });
    });
    expect(await screen.findByText(/Announcement delivered to 3 recipients/)).toBeInTheDocument();
  });

  it('uses platform stats for headline totals and labels the latest-100 sample', async () => {
    adminService.getOrders.mockResolvedValue({ items: adminAnalyticsOrders, meta: adminMeta(1, 4) });
    adminService.getProducts.mockResolvedValue({ items: adminAnalyticsProducts, meta: adminMeta(1, 3) });
    adminService.getSalespeople.mockResolvedValue({ items: adminSellers, meta: adminMeta(1, 2) });
    renderAt('/admin/analytics', '/admin/analytics', <AdminAnalyticsPage />);

    expect(await screen.findByRole('heading', { level: 1, name: 'Analytics' })).toBeInTheDocument();
    expect(screen.getByText(/latest 100 orders, products and sellers/)).toBeInTheDocument();
    const totals = screen.getByRole('region', { name: 'All-time platform totals' });
    expect(within(totals).getByText('NPR 62,000')).toBeInTheDocument();
    expect(within(totals).getByText('Total orders').closest('.rounded-2xl')).toHaveTextContent('2');
    expect(screen.getByRole('link', { name: 'Working Laptop' })).toHaveAttribute(
      'href',
      '/admin/products/product-2',
    );
    expect(screen.getByText('5 sold')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Naya Bazar Electronics & Books' })).toHaveAttribute(
      'href',
      '/admin/sellers/profile-1',
    );
  });

  it('renders audit entries, validates date ranges and converts filters to UTC', async () => {
    const user = userEvent.setup();
    renderAt('/admin/audit-logs', '/admin/audit-logs', <AdminAuditLogsPage />);

    expect(await screen.findByRole('heading', { level: 1, name: 'Audit logs' })).toBeInTheDocument();
    expect(screen.getByText('Rejected product')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open product' })).toHaveAttribute(
      'href',
      '/admin/products/product-1',
    );
    expect(screen.getAllByText('View metadata')).toHaveLength(2);

    await user.type(screen.getByLabelText('Action contains'), 'product.rejected');
    await user.type(screen.getByLabelText('From date'), '2026-02-03');
    await user.type(screen.getByLabelText('To date'), '2026-02-02');
    await user.click(screen.getByRole('button', { name: 'Apply filters' }));
    expect(screen.getByRole('alert')).toHaveTextContent('start date must be on or before the end date');

    await user.clear(screen.getByLabelText('From date'));
    await user.type(screen.getByLabelText('From date'), '2026-02-01');
    await user.click(screen.getByRole('button', { name: 'Apply filters' }));
    await waitFor(() => {
      expect(adminService.getAuditLogs).toHaveBeenLastCalledWith({
        actorId: '',
        action: 'product.rejected',
        entityType: '',
        entityId: '',
        from: '2026-02-01T00:00:00.000Z',
        to: '2026-02-02T23:59:59.999Z',
        page: 1,
        limit: 10,
      });
    });
  });
});

describe('Admin notifications', () => {
  it('reuses the notifications page with admin copy and role-aware links', async () => {
    renderAppRoutes('/admin/notifications', [
      <Route key="notifications" path="/admin/notifications" element={<NotificationsPage />} />,
      <Route key="order" path="/admin/orders/:id" element={<div>Admin order destination</div>} />,
    ]);

    expect(await screen.findByRole('heading', { level: 1, name: 'Notifications' })).toBeInTheDocument();
    expect(screen.getByText(/Admin announcements and account updates appear here/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /View order/ })).toHaveAttribute(
      'href',
      '/admin/orders/order-1',
    );
    expect(screen.getByRole('link', { name: /View seller/ })).toHaveAttribute(
      'href',
      '/admin/sellers/profile-1',
    );
  });

  it('maps every admin notification payload to an existing admin route', () => {
    expect(getNotificationLink({ data: { orderId: 'o1' } }, '/admin')).toEqual({
      to: '/admin/orders/o1',
      label: 'View order',
    });
    expect(getNotificationLink({ data: { productId: 'p1' } }, '/admin')).toEqual({
      to: '/admin/products/p1',
      label: 'View product',
    });
    expect(getNotificationLink({ data: { salespersonProfileId: 's1' } }, '/admin')).toEqual({
      to: '/admin/sellers/s1',
      label: 'View seller',
    });
    expect(getNotificationLink({ data: { reportId: 'r1' } }, '/admin')).toEqual({
      to: '/admin/reports',
      label: 'View reports',
    });
    expect(getNotificationLink({ data: { userId: 'u1' } }, '/admin')).toEqual({
      to: '/admin/users/u1',
      label: 'View user',
    });
    expect(getNotificationLink({ data: { conversationId: 'c1' } }, '/admin')).toBeNull();

    renderAppRoutes('/admin/notifications', [
      <Route
        key="row"
        path="/admin/notifications"
        element={
          <ul>
            <NotificationRow
              notification={adminNotifications[0]}
              basePath="/admin"
            />
          </ul>
        }
      />,
    ]);
    expect(screen.getByRole('link', { name: /View order/ })).toHaveAttribute(
      'href',
      '/admin/orders/order-1',
    );
  });
});
