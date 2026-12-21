import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  canCancelOrder,
  canConfirmDelivery,
  canDisputeOrder,
  canPayOnline,
  canReturnOrder,
  canReviewOrderItem,
  formatAddressLines,
  getOrderItemCount,
  getOrderSellerName,
} from '../lib/orders';
import { addressSchema, reviewSchema } from '../lib/schemas/customerSchemas';

vi.mock('../services/customerService', () => ({
  customerService: {
    getNotifications: vi.fn(),
    markNotificationRead: vi.fn(),
    markAllNotificationsRead: vi.fn(),
  },
}));

import { customerService } from '../services/customerService';
import { useNotificationStore } from '../store/notificationStore';
import {
  cancelledPaidOrder,
  codOrder,
  deliveredOrder,
  notifications,
  onlineFailedOrder,
  onlinePendingOrder,
  orderItem,
  shippedCodOrder,
} from './customerFixtures';

describe('order business-rule helpers', () => {
  it('mirrors backend action eligibility for each order status', () => {
    expect(canCancelOrder(codOrder)).toBe(true);
    expect(canCancelOrder({ ...codOrder, status: 'CONFIRMED' })).toBe(true);
    expect(canCancelOrder({ ...codOrder, status: 'SHIPPED' })).toBe(false);
    expect(canCancelOrder({ ...codOrder, status: 'DELIVERED' })).toBe(false);

    expect(canConfirmDelivery(shippedCodOrder)).toBe(true);
    expect(canConfirmDelivery(codOrder)).toBe(false);
    // Online orders must be paid before delivery can be confirmed.
    expect(canConfirmDelivery({ ...shippedCodOrder, paymentMethod: 'ONLINE', paymentStatus: 'PENDING' })).toBe(false);
    expect(canConfirmDelivery({ ...shippedCodOrder, paymentMethod: 'ONLINE', paymentStatus: 'PAID' })).toBe(true);
  });

  it('only allows paying unpaid ONLINE orders in PENDING or CONFIRMED state', () => {
    expect(canPayOnline(onlinePendingOrder)).toBe(true);
    expect(canPayOnline(onlineFailedOrder)).toBe(true);
    expect(canPayOnline(codOrder)).toBe(false);
    expect(canPayOnline({ ...onlinePendingOrder, paymentStatus: 'PAID' })).toBe(false);
    expect(canPayOnline({ ...onlinePendingOrder, status: 'SHIPPED' })).toBe(false);
  });

  it('checks return eligibility against the delivered date and return window', () => {
    const now = new Date('2026-02-10T10:00:00.000Z').getTime();
    expect(canReturnOrder(deliveredOrder, 7, now)).toBe(true);
    expect(canReturnOrder(deliveredOrder, 3, now)).toBe(false);
    expect(canReturnOrder(deliveredOrder, 0, now)).toBe(false);
    expect(canReturnOrder(codOrder, 7, now)).toBe(false);
    // When the window is unknown, only the delivered check applies.
    expect(canReturnOrder(deliveredOrder, null, now)).toBe(true);
  });

  it('allows disputes on active orders and reviews only on delivered items without a review', () => {
    expect(canDisputeOrder(codOrder)).toBe(true);
    expect(canDisputeOrder(deliveredOrder)).toBe(true);
    expect(canDisputeOrder(cancelledPaidOrder)).toBe(false);

    expect(canReviewOrderItem(deliveredOrder, orderItem)).toBe(true);
    expect(canReviewOrderItem(codOrder, orderItem)).toBe(false);
    expect(
      canReviewOrderItem(deliveredOrder, {
        ...orderItem,
        review: { id: 'review-1', status: 'PENDING' },
      }),
    ).toBe(false);
  });

  it('formats addresses and order metadata', () => {
    expect(formatAddressLines(codOrder.shipping)).toEqual([
      'Aarav Sharma',
      '+9779811111111',
      'Baneshwor Height',
      'Kathmandu, Bagmati, 44600',
      'Nepal',
    ]);
    expect(getOrderSellerName(codOrder)).toBe('Naya Bazar Electronics & Books');
    expect(getOrderItemCount(deliveredOrder)).toBe(1);
  });
});

describe('customer schemas', () => {
  const validAddress = {
    label: 'Home',
    fullName: 'Aarav Sharma',
    phone: '+977 9811111111',
    line1: 'Baneshwor Height',
    line2: '',
    city: 'Kathmandu',
    state: '',
    postalCode: '',
    country: 'Nepal',
    isDefault: false,
  };

  it('validates addresses with the same rules as the backend', () => {
    expect(addressSchema.safeParse(validAddress).success).toBe(true);
    expect(addressSchema.safeParse({ ...validAddress, phone: 'abc' }).success).toBe(false);
    expect(addressSchema.safeParse({ ...validAddress, line1: 'No' }).success).toBe(false);
    expect(addressSchema.safeParse({ ...validAddress, fullName: 'A' }).success).toBe(false);
  });

  it('requires a star rating from 1 to 5 for reviews', () => {
    expect(reviewSchema.safeParse({ rating: 5, comment: 'Great' }).success).toBe(true);
    expect(reviewSchema.safeParse({ rating: 0, comment: '' }).success).toBe(false);
    expect(reviewSchema.safeParse({ rating: 6, comment: '' }).success).toBe(false);
  });
});

describe('notification store', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useNotificationStore.getState().reset();
  });

  it('loads notifications and tracks the unread count', async () => {
    customerService.getNotifications.mockResolvedValue({
      items: notifications,
      meta: { total: 3, unreadCount: 2 },
    });

    await useNotificationStore.getState().load({ force: true });
    const state = useNotificationStore.getState();
    expect(state.items).toHaveLength(3);
    expect(state.unreadCount).toBe(2);
    expect(state.loaded).toBe(true);
  });

  it('records realtime notifications once and increments unread count', () => {
    useNotificationStore.getState().receive(notifications[0]);
    useNotificationStore.getState().receive(notifications[0]);
    useNotificationStore.getState().receive({ ...notifications[1], id: 'new-read', isRead: true });

    const state = useNotificationStore.getState();
    expect(state.items).toHaveLength(2);
    expect(state.unreadCount).toBe(1);
  });

  it('marks one notification as read and then all as read', async () => {
    useNotificationStore.setState({ items: notifications, unreadCount: 2, loaded: true });
    customerService.markNotificationRead.mockResolvedValue({
      ...notifications[0],
      isRead: true,
      readAt: '2026-02-03T00:00:00.000Z',
    });
    customerService.markAllNotificationsRead.mockResolvedValue({ updated: 1 });

    await useNotificationStore.getState().markRead('notification-1');
    let state = useNotificationStore.getState();
    expect(state.items.find((item) => item.id === 'notification-1').isRead).toBe(true);
    expect(state.unreadCount).toBe(1);

    await useNotificationStore.getState().markAllRead();
    state = useNotificationStore.getState();
    expect(state.items.every((item) => item.isRead)).toBe(true);
    expect(state.unreadCount).toBe(0);
  });
});
