import { Router } from 'express';
import * as notificationController from '../controllers/notification.controller.js';
import { authenticate } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  notificationQuerySchema,
  notificationIdParamsSchema,
} from '../validators/admin.validators.js';

const router = Router();
router.use(authenticate);

/**
 * @openapi
 * /notifications:
 *   get:
 *     tags: [Notifications]
 *     summary: List the authenticated user's notifications
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { name: unreadOnly, in: query, schema: { type: boolean } }
 *       - { $ref: '#/components/parameters/Page' }
 *       - { $ref: '#/components/parameters/Limit' }
 *     responses:
 *       200: { description: Notifications with unread count }
 */
router.get(
  '/',
  validate({ query: notificationQuerySchema.shape.query }),
  notificationController.listNotifications
);

/**
 * @openapi
 * /notifications/read-all:
 *   patch:
 *     tags: [Notifications]
 *     summary: Mark all of the authenticated user's notifications as read
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Notifications marked read }
 */
router.patch('/read-all', notificationController.markAllNotificationsRead);

/**
 * @openapi
 * /notifications/{id}/read:
 *   patch:
 *     tags: [Notifications]
 *     summary: Mark one owned notification as read
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ $ref: '#/components/parameters/PathId' }]
 *     responses:
 *       200: { description: Notification marked read }
 *       404: { $ref: '#/components/responses/NotFound' }
 */
router.patch(
  '/:id/read',
  validate({ params: notificationIdParamsSchema.shape.params }),
  notificationController.markNotificationRead
);

export default router;
