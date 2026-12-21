import prisma from '../config/prisma.js';
import ApiError from '../utils/ApiError.js';
import { getPagination } from '../utils/pagination.js';
import { emitToUser } from '../sockets/index.js';

export async function notify(
  { userId, type, title, body, data, emit = true },
  client = prisma
) {
  const notification = await client.notification.create({
    data: {
      userId,
      type,
      title,
      body,
      data: data ?? undefined,
    },
  });
  if (emit) {
    emitToUser(userId, 'notification:new', publicNotification(notification));
  }
  return notification;
}

export async function notifyMany(
  items,
  { client = prisma, emit = true } = {}
) {
  if (!items.length) return { count: 0 };
  const created = [];
  for (const item of items) {
    const notification = await client.notification.create({
      data: {
        userId: item.userId,
        type: item.type,
        title: item.title,
        body: item.body,
        data: item.data ?? undefined,
      },
    });
    created.push(notification);
  }
  if (emit) {
    for (const notification of created) {
      emitToUser(notification.userId, 'notification:new', publicNotification(notification));
    }
  }
  return { count: created.length };
}

export function publicNotification(notification) {
  return {
    id: notification.id,
    type: notification.type,
    title: notification.title,
    body: notification.body,
    data: notification.data ?? null,
    isRead: notification.isRead,
    readAt: notification.readAt,
    createdAt: notification.createdAt,
  };
}

export async function listNotifications(userId, query) {
  const { page, limit, skip } = getPagination(query);
  const where = { userId };
  if (query.unreadOnly) where.isRead = false;

  const [items, total, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.notification.count({ where }),
    prisma.notification.count({ where: { userId, isRead: false } }),
  ]);

  return {
    items: items.map(publicNotification),
    meta: { page, limit, total, totalPages: Math.ceil(total / limit), unreadCount },
  };
}

export async function markNotificationRead(userId, notificationId) {
  const notification = await prisma.notification.findFirst({
    where: { id: notificationId, userId },
  });
  if (!notification) throw ApiError.notFound('Notification not found');
  if (notification.isRead) return publicNotification(notification);

  const updated = await prisma.notification.update({
    where: { id: notification.id },
    data: { isRead: true, readAt: new Date() },
  });
  return publicNotification(updated);
}

export async function markAllNotificationsRead(userId) {
  const result = await prisma.notification.updateMany({
    where: { userId, isRead: false },
    data: { isRead: true, readAt: new Date() },
  });
  return { updated: result.count };
}
