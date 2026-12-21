import * as notificationService from '../services/notification.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

export const listNotifications = asyncHandler(async (req, res) => {
  const { items, meta } = await notificationService.listNotifications(
    req.user.id,
    req.validated.query
  );
  return sendSuccess(res, { message: 'Notifications retrieved', data: items, meta });
});

export const markNotificationRead = asyncHandler(async (req, res) => {
  const notification = await notificationService.markNotificationRead(
    req.user.id,
    req.validated.params.id
  );
  return sendSuccess(res, { message: 'Notification marked as read', data: notification });
});

export const markAllNotificationsRead = asyncHandler(async (req, res) => {
  const result = await notificationService.markAllNotificationsRead(req.user.id);
  return sendSuccess(res, { message: 'All notifications marked as read', data: result });
});
