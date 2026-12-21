import { describe, expect, it } from 'vitest';
import {
  buildAdminAnalytics,
  formatPercent,
  formatSettingDisplay,
  getAdminOrderActions,
  getAuditActionLabel,
  getCategoryParentOptions,
  getRefundActions,
  getSettingDraft,
  validateSettingDraft,
} from '../lib/admin';
import { canAccessPath, getHomePath } from '../lib/roles';
import {
  adminAnalyticsOrders,
  adminAnalyticsProducts,
  adminCategoryTree,
  adminSellers,
} from './adminFixtures';

describe('admin route guards and formatting', () => {
  it('only allows administrators into the admin workspace', () => {
    expect(canAccessPath('/admin', 'ADMIN')).toBe(true);
    expect(canAccessPath('/admin/users/user-1', 'ADMIN')).toBe(true);
    expect(canAccessPath('/admin', 'USER')).toBe(false);
    expect(canAccessPath('/admin/orders', 'SALESPERSON')).toBe(false);
    expect(getHomePath('ADMIN')).toBe('/admin');
    expect(formatPercent(0.1)).toBe('10%');
    expect(formatPercent(undefined)).toBe('—');
  });
});

describe('admin order and refund action helpers', () => {
  it('matches backend order transitions and only offers REFUNDED when payment is refunded', () => {
    const pending = { status: 'PENDING', paymentStatus: 'PENDING' };
    expect(getAdminOrderActions(pending).map((action) => action.status)).toEqual([
      'CONFIRMED',
      'CANCELLED',
      'DISPUTED',
    ]);
    const returned = { status: 'RETURNED', paymentStatus: 'PAID' };
    expect(getAdminOrderActions(returned).map((action) => action.status)).toEqual(['DISPUTED']);
    const refunded = { status: 'DISPUTED', paymentStatus: 'REFUNDED' };
    expect(getAdminOrderActions(refunded).map((action) => action.status)).toContain('REFUNDED');
    expect(getAdminOrderActions({ status: 'REFUNDED', paymentStatus: 'REFUNDED' })).toEqual([]);
    expect(getAdminOrderActions({ status: 'CANCELLED', paymentStatus: 'PAID' })).toEqual([]);
  });

  it('limit refund actions to valid status transitions', () => {
    expect(getRefundActions({ status: 'PENDING' }).map((action) => action.status)).toEqual([
      'APPROVED',
      'REJECTED',
    ]);
    expect(getRefundActions({ status: 'APPROVED' }).map((action) => action.status)).toEqual([
      'PROCESSED',
      'REJECTED',
    ]);
    expect(getRefundActions({ status: 'PROCESSING' })).toEqual([
      { status: 'PROCESSED', label: 'Retry processing', variant: 'secondary' },
    ]);
    expect(getRefundActions({ status: 'PROCESSED' })).toEqual([]);
    expect(getRefundActions({ status: 'REJECTED' })).toEqual([]);
  });
});

describe('admin category helpers', () => {
  it('orders parent options with depth and excludes the edited category subtree', () => {
    expect(getCategoryParentOptions(adminCategoryTree).map((option) => option.label)).toEqual([
      'Electronics',
      '— Cameras',
      'Seasonal',
    ]);
    expect(
      getCategoryParentOptions(adminCategoryTree, 'category-1').map((option) => option.label),
    ).toEqual(['Seasonal']);
    expect(
      getCategoryParentOptions(adminCategoryTree, 'category-2').map((option) => option.label),
    ).toEqual(['Electronics', 'Seasonal']);
  });
});

describe('admin settings validation helpers', () => {
  it('validates numeric and email settings and formats display values', () => {
    expect(validateSettingDraft('commission_rate', '0.1')).toEqual({ ok: true, value: 0.1 });
    expect(validateSettingDraft('commission_rate', '1.2').ok).toBe(false);
    expect(validateSettingDraft('delivery_fee', '-1').ok).toBe(false);
    expect(validateSettingDraft('delivery_fee', '100')).toEqual({ ok: true, value: 100 });
    expect(validateSettingDraft('return_window_days', '7.5').ok).toBe(false);
    expect(validateSettingDraft('return_window_days', '7')).toEqual({ ok: true, value: 7 });
    expect(validateSettingDraft('support_email', 'not-an-email').ok).toBe(false);
    expect(validateSettingDraft('support_email', 'help@example.com')).toEqual({
      ok: true,
      value: 'help@example.com',
    });
    expect(validateSettingDraft('platform_name', '')).not.toEqual({ ok: true, value: '' });
    expect(validateSettingDraft('maintenance_mode', true)).toEqual({ ok: true, value: true });
    expect(validateSettingDraft('maintenance_mode', 'true').ok).toBe(false);

    expect(getSettingDraft({ value: false })).toBe(false);
    expect(getSettingDraft({ value: 0.1 })).toBe('0.1');
    expect(formatSettingDisplay('maintenance_mode', true)).toBe('On');
    expect(formatSettingDisplay('commission_rate', 0.1)).toBe('0.1 (10%)');
    expect(formatSettingDisplay('delivery_fee', 100)).toBe('NPR 100');
    expect(formatSettingDisplay('return_window_days', 1)).toBe('1 day');
  });
});

describe('admin audit and analytics helpers', () => {
  it('labels known audit actions and humanizes unknown action codes', () => {
    expect(getAuditActionLabel('product.rejected')).toBe('Rejected product');
    expect(getAuditActionLabel('custom.action_name')).toBe('Custom Action Name');
    expect(getAuditActionLabel('')).toBe('Unknown action');
  });

  it('aggregates sample analytics while excluding cancelled value and ranking performance', () => {
    const analytics = buildAdminAnalytics({
      orders: adminAnalyticsOrders,
      products: adminAnalyticsProducts,
      salespeople: adminSellers,
    });

    expect(analytics.orderSummary).toMatchObject({
      totalOrders: 4,
      deliveredOrders: 1,
      cancelledOrders: 1,
      disputedOrders: 0,
      orderValue: 62000 * 3,
      collectedValue: 62000 * 2,
    });
    expect(analytics.ordersByStatus).toMatchObject({ DELIVERED: 1, CANCELLED: 1 });
    expect(analytics.productSummary).toMatchObject({
      totalProducts: 3,
      totalViews: 125,
      totalWishlist: 10,
      totalSold: 7,
    });
    expect(analytics.productsByStatus.APPROVED).toBe(3);
    expect(analytics.productPerformance.map((product) => product.id)).toEqual([
      'product-1',
      'product-2',
      'product-3',
    ]);
    expect(analytics.sellerPerformance[0]).toMatchObject({
      profileId: 'profile-1',
      businessName: 'Naya Bazar Electronics & Books',
      recentOrders: 4,
      deliveredOrders: 1,
      cancelledOrders: 1,
      recentOrderValue: 62000 * 3,
    });
  });
});
