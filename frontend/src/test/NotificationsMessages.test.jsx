import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const realtimeMock = vi.hoisted(() => {
  const handlers = new Map();
  const stateListeners = new Set();
  const state = { current: 'connected' };
  return { handlers, stateListeners, state };
});

vi.mock('../lib/realtime', () => ({
  subscribeRealtime: vi.fn((event, handler) => {
    if (!realtimeMock.handlers.has(event)) realtimeMock.handlers.set(event, new Set());
    realtimeMock.handlers.get(event).add(handler);
    return () => realtimeMock.handlers.get(event)?.delete(handler);
  }),
  connectRealtime: vi.fn(),
  disconnectRealtime: vi.fn(),
  getConnectionState: vi.fn(() => realtimeMock.state.current),
  subscribeConnectionState: vi.fn((listener) => {
    realtimeMock.stateListeners.add(listener);
    return () => realtimeMock.stateListeners.delete(listener);
  }),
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

import { customerService } from '../services/customerService';
import { useNotificationStore } from '../store/notificationStore';
import NotificationsPage from '../pages/NotificationsPage';
import MessagesPage from '../pages/MessagesPage';
import RealtimeBridge from '../components/realtime/RealtimeBridge';
import {
  conversation,
  conversationDetail,
  conversationMessages,
  customer,
  notifications,
} from './customerFixtures';
import { Route, getLocation, renderAppRoutes, setAuthUser } from './testUtils';

function emitRealtime(event, payload) {
  const handlers = realtimeMock.handlers.get(event);
  if (handlers) [...handlers].forEach((handler) => handler(payload));
}

function setRealtimeState(next) {
  realtimeMock.state.current = next;
  realtimeMock.stateListeners.forEach((listener) => listener(next));
}

function renderNotifications() {
  return renderAppRoutes('/account/notifications', [
    <Route
      key="notifications"
      path="/account/notifications"
      element={
        <>
          <RealtimeBridge />
          <NotificationsPage />
        </>
      }
    />,
    <Route key="order" path="/account/orders/:id" element={<div>Order destination</div>} />,
    <Route key="messages" path="/account/messages/:conversationId" element={<div>Messages destination</div>} />,
  ]);
}

function renderMessages(entry = '/account/messages') {
  return renderAppRoutes(entry, [
    <Route key="messages" path="/account/messages" element={<MessagesPage />} />,
    <Route key="conversation" path="/account/messages/:conversationId" element={<MessagesPage />} />,
    <Route key="products" path="/products" element={<div>Products destination</div>} />,
  ]);
}

beforeEach(() => {
  vi.clearAllMocks();
  realtimeMock.handlers.clear();
  realtimeMock.stateListeners.clear();
  realtimeMock.state.current = 'connected';
  useNotificationStore.getState().reset();
  setAuthUser(customer);

  customerService.getNotifications.mockResolvedValue({
    items: notifications,
    meta: { total: 3, unreadCount: 2 },
  });
  customerService.getConversations.mockResolvedValue({
    items: [conversation],
    meta: { total: 1 },
  });
  customerService.getConversation.mockResolvedValue(conversationDetail);
  customerService.getMessages.mockResolvedValue({
    items: conversationMessages,
    meta: { page: 1, limit: 100, total: 2, totalPages: 1 },
  });
  customerService.markConversationRead.mockResolvedValue({
    conversationId: 'conversation-1',
    markedRead: 1,
    readAt: '2026-02-01T10:10:00.000Z',
  });
});

describe('NotificationsPage', () => {
  it('lists notifications, filters unread, marks one as read and then all as read', async () => {
    const user = userEvent.setup();
    customerService.markNotificationRead.mockResolvedValue({
      ...notifications[0],
      isRead: true,
      readAt: '2026-02-03T00:00:00.000Z',
    });
    customerService.markAllNotificationsRead.mockResolvedValue({ updated: 1 });
    renderNotifications();

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Notifications' }),
    ).toBeInTheDocument();
    expect(await screen.findByText('Order placed')).toBeInTheDocument();
    expect(screen.getByText('New message from Sita Maharjan')).toBeInTheDocument();
    expect(screen.getByText('Payment received')).toBeInTheDocument();
    expect(screen.getByText(/You have 2 unread notifications\./)).toBeInTheDocument();
    const placedRow = screen.getByText('Order placed').closest('li');
    expect(within(placedRow).getByRole('link', { name: /View order/ })).toHaveAttribute(
      'href',
      '/account/orders/order-1',
    );

    await user.click(screen.getByRole('button', { name: 'Mark "Order placed" as read' }));
    await waitFor(() =>
      expect(customerService.markNotificationRead).toHaveBeenCalledWith('notification-1'),
    );
    expect(await screen.findByText(/You have 1 unread notification\./)).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Mark "Order placed" as read' }),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Unread (1)' }));
    expect(screen.getByText('Payment received')).toBeInTheDocument();
    expect(screen.queryByText('Order placed')).not.toBeInTheDocument();
    expect(screen.queryByText('New message from Sita Maharjan')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Mark all as read' }));
    await waitFor(() => expect(customerService.markAllNotificationsRead).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('No unread notifications')).toBeInTheDocument();
    expect(screen.getByText('All notifications marked as read.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mark all as read' })).toBeDisabled();
  });

  it('shows realtime notifications at the top and updates the unread count', async () => {
    renderNotifications();
    await screen.findByText('Order placed');

    emitRealtime('notification:new', {
      id: 'notification-4',
      type: 'ORDER_STATUS_CHANGED',
      title: 'Order shipped',
      body: 'Your order ORD-2026-0001 is now shipped.',
      data: { orderId: 'order-1', status: 'SHIPPED' },
      isRead: false,
      readAt: null,
      createdAt: '2026-02-03T10:00:00.000Z',
    });

    expect(await screen.findByText('Order shipped')).toBeInTheDocument();
    expect(screen.getByText(/You have 3 unread notifications\./)).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'All (4)' })).toBeInTheDocument();
  });

  it('shows an empty state when there are no notifications', async () => {
    customerService.getNotifications.mockResolvedValue({
      items: [],
      meta: { total: 0, unreadCount: 0 },
    });
    renderNotifications();
    expect(await screen.findByText('No notifications yet')).toBeInTheDocument();
    expect(screen.getByText(/You are all caught up\./)).toBeInTheDocument();
  });

  it('shows a load error and retries', async () => {
    const user = userEvent.setup();
    customerService.getNotifications
      .mockRejectedValueOnce({ response: { status: 500, data: { message: 'Notification service down' } } })
      .mockResolvedValueOnce({
        items: notifications,
        meta: { total: 3, unreadCount: 2 },
      });
    renderNotifications();

    expect(await screen.findByText("We couldn't load your notifications")).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Order placed')).toBeInTheDocument();
  });
});

describe('MessagesPage', () => {
  it('lists conversations with unread badges, opens one, shows history and marks it read', async () => {
    const user = userEvent.setup();
    renderMessages();

    expect(await screen.findByRole('heading', { level: 1, name: 'Messages' })).toBeInTheDocument();
    const listItem = await screen.findByRole('button', {
      name: /Naya Bazar Electronics & Books/,
    });
    expect(within(listItem).getByLabelText('1 unread message')).toBeInTheDocument();
    expect(within(listItem).getByText('You: Is the price negotiable?')).toBeInTheDocument();
    expect(screen.getByText('Select a conversation')).toBeInTheDocument();

    await user.click(listItem);

    await waitFor(() => expect(getLocation()).toBe('/account/messages/conversation-1'));
    expect(await screen.findByText('Yes, slightly. Make an offer.')).toBeInTheDocument();
    expect(screen.getByText('Is the price negotiable?')).toBeInTheDocument();
    expect(screen.getAllByText('Naya Bazar Electronics & Books').length).toBeGreaterThan(0);
    expect(screen.getByRole('link', { name: /Visit storefront/ })).toHaveAttribute(
      'href',
      '/salespeople/seller-1',
    );
    expect(screen.getByRole('link', { name: /iPhone 13 128GB/ })).toHaveAttribute(
      'href',
      '/products/product-1',
    );
    await waitFor(() =>
      expect(customerService.markConversationRead).toHaveBeenCalledWith('conversation-1'),
    );
    await waitFor(() =>
      expect(screen.queryByLabelText('1 unread message')).not.toBeInTheDocument(),
    );
  });

  it('sends a message and keeps the draft when sending fails', async () => {
    const user = userEvent.setup();
    customerService.sendMessage
      .mockResolvedValueOnce({
        id: 'message-3',
        conversationId: 'conversation-1',
        senderId: 'customer-1',
        body: 'Can you do 60000?',
        readAt: null,
        createdAt: '2026-02-01T10:20:00.000Z',
        isMine: true,
        sender: { id: 'customer-1', fullName: 'Aarav Sharma', avatarUrl: null },
      })
      .mockRejectedValueOnce({
        response: { status: 500, data: { message: 'The server could not send your message' } },
      });
    renderMessages('/account/messages/conversation-1');
    await screen.findByText('Yes, slightly. Make an offer.');

    const textarea = screen.getByLabelText('Write a message');
    await user.type(textarea, 'Can you do 60000?');
    await user.click(screen.getByRole('button', { name: 'Send message' }));

    await waitFor(() =>
      expect(customerService.sendMessage).toHaveBeenCalledWith('conversation-1', 'Can you do 60000?'),
    );
    expect(await screen.findByText('Can you do 60000?')).toBeInTheDocument();
    expect(textarea).toHaveValue('');

    await user.type(textarea, 'Hello again');
    await user.click(screen.getByRole('button', { name: 'Send message' }));
    expect(await screen.findByText('The server could not send your message')).toBeInTheDocument();
    expect(textarea).toHaveValue('Hello again');
  });

  it('updates the thread in real time for new messages, sent messages and read receipts', async () => {
    renderMessages('/account/messages/conversation-1');
    await screen.findByText('Yes, slightly. Make an offer.');
    await waitFor(() =>
      expect(customerService.markConversationRead).toHaveBeenCalledWith('conversation-1'),
    );
    const readCallsBefore = customerService.markConversationRead.mock.calls.length;

    const thread = screen.getByRole('region', { name: 'Conversation' });
    emitRealtime('message:new', {
      id: 'message-4',
      conversationId: 'conversation-1',
      senderId: 'seller-1',
      body: 'Sure, 60000 works.',
      readAt: null,
      createdAt: '2026-02-01T10:30:00.000Z',
      sender: { id: 'seller-1', fullName: 'Sita Maharjan', avatarUrl: null },
    });
    expect(await within(thread).findByText('Sure, 60000 works.')).toBeInTheDocument();
    await waitFor(() =>
      expect(customerService.markConversationRead.mock.calls.length).toBeGreaterThan(readCallsBefore),
    );

    emitRealtime('message:sent', {
      id: 'message-5',
      conversationId: 'conversation-1',
      senderId: 'customer-1',
      body: 'Deal.',
      readAt: null,
      createdAt: '2026-02-01T10:31:00.000Z',
      sender: { id: 'customer-1', fullName: 'Aarav Sharma', avatarUrl: null },
    });
    expect(await within(thread).findByText('Deal.')).toBeInTheDocument();

    // The same message must not be duplicated by the send response and socket.
    emitRealtime('message:sent', {
      id: 'message-5',
      conversationId: 'conversation-1',
      senderId: 'customer-1',
      body: 'Deal.',
      readAt: null,
      createdAt: '2026-02-01T10:31:00.000Z',
    });
    expect(within(thread).getAllByText('Deal.')).toHaveLength(1);
    expect(within(thread).getAllByText('Sent').length).toBeGreaterThan(0);

    emitRealtime('message:read', {
      conversationId: 'conversation-1',
      readerId: 'seller-1',
      readAt: '2026-02-01T10:35:00.000Z',
    });
    expect(await within(thread).findAllByText('Seen')).toHaveLength(2);
    expect(within(thread).queryByText('Sent')).not.toBeInTheDocument();
  });

  it('shows a reconnecting state and refreshes conversations and the thread after reconnecting', async () => {
    renderMessages('/account/messages/conversation-1');
    await screen.findByText('Yes, slightly. Make an offer.');
    const conversationsBefore = customerService.getConversations.mock.calls.length;
    const threadBefore = customerService.getConversation.mock.calls.length;

    setRealtimeState('reconnecting');
    expect(await screen.findByText(/Connection lost\. Reconnecting/)).toBeInTheDocument();

    setRealtimeState('connected');
    emitRealtime('realtime:connected', null);
    await waitFor(() =>
      expect(customerService.getConversations.mock.calls.length).toBeGreaterThan(conversationsBefore),
    );
    await waitFor(() =>
      expect(customerService.getConversation.mock.calls.length).toBeGreaterThan(threadBefore),
    );
    expect(screen.queryByText(/Connection lost\. Reconnecting/)).not.toBeInTheDocument();
  });

  it('keeps the conversation list usable when conversation history is > 100 messages', async () => {
    customerService.getMessages
      .mockResolvedValueOnce({
        items: [conversationMessages[0]],
        meta: { page: 1, limit: 100, total: 2, totalPages: 2 },
      })
      .mockResolvedValueOnce({
        items: [conversationMessages[1]],
        meta: { page: 2, limit: 100, total: 2, totalPages: 2 },
      });
    renderMessages('/account/messages/conversation-1');

    expect(await screen.findByText('Yes, slightly. Make an offer.')).toBeInTheDocument();
    expect(screen.getByText('Is the price negotiable?')).toBeInTheDocument();
    expect(customerService.getMessages).toHaveBeenCalledWith('conversation-1', { page: 1, limit: 100 });
    expect(customerService.getMessages).toHaveBeenCalledWith('conversation-1', { page: 2, limit: 100 });
  });

  it('shows not-found and empty states', async () => {
    customerService.getConversations.mockResolvedValue({ items: [], meta: { total: 0 } });
    const { unmount } = renderMessages();
    expect(await screen.findByText('No conversations yet')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Browse products' })).toHaveAttribute('href', '/products');
    unmount();

    customerService.getConversation.mockRejectedValue({
      response: { status: 404, data: { message: 'Conversation not found' } },
    });
    customerService.getMessages.mockRejectedValue({
      response: { status: 404, data: { message: 'Conversation not found' } },
    });
    renderMessages('/account/messages/unknown-conversation');
    expect(await screen.findByText('Conversation not found')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'All conversations' })).toHaveAttribute(
      'href',
      '/account/messages',
    );
  });
});
