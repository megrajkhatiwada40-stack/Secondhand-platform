import { Router } from 'express';
import * as messageController from '../controllers/message.controller.js';
import { authenticate } from '../middleware/auth.js';
import { authorize } from '../middleware/rbac.js';
import { validate } from '../middleware/validate.js';
import {
  startConversationSchema,
  conversationIdParamsSchema,
  sendMessageSchema,
  conversationListQuerySchema,
  messagesQuerySchema,
} from '../validators/message.validators.js';

const router = Router();
router.use(authenticate, authorize('USER', 'SALESPERSON'));

/**
 * @openapi
 * /conversations:
 *   get:
 *     tags: [Messaging]
 *     summary: List the current user's conversations
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { $ref: '#/components/parameters/Page' }
 *       - { $ref: '#/components/parameters/Limit' }
 *     responses:
 *       200: { description: Conversations }
 *   post:
 *     tags: [Messaging]
 *     summary: Start (or reuse) a conversation with an approved seller
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [sellerId]
 *             properties:
 *               sellerId: { type: string, description: Seller user id }
 *               productId: { type: string }
 *     responses:
 *       201: { description: Conversation created }
 *       200: { description: Existing conversation returned }
 *       404: { description: Seller not found or not approved }
 */
router.get(
  '/',
  validate({ query: conversationListQuerySchema.shape.query }),
  messageController.listConversations
);
router.post(
  '/',
  authorize('USER'),
  validate({ body: startConversationSchema.shape.body }),
  messageController.startConversation
);

/**
 * @openapi
 * /conversations/{id}:
 *   get:
 *     tags: [Messaging]
 *     summary: Get a conversation (participants only)
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ $ref: '#/components/parameters/PathId' }]
 *     responses:
 *       200: { description: Conversation }
 *       404: { description: Conversation not found or not a participant }
 */
router.get(
  '/:id',
  validate({ params: conversationIdParamsSchema.shape.params }),
  messageController.getConversation
);

/**
 * @openapi
 * /conversations/{id}/messages:
 *   get:
 *     tags: [Messaging]
 *     summary: List messages in a conversation
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - $ref: '#/components/parameters/PathId'
 *       - { $ref: '#/components/parameters/Page' }
 *       - { $ref: '#/components/parameters/Limit' }
 *     responses:
 *       200: { description: Messages }
 *       404: { description: Conversation not found or not a participant }
 *   post:
 *     tags: [Messaging]
 *     summary: Send a message in a conversation
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ $ref: '#/components/parameters/PathId' }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [body]
 *             properties:
 *               body: { type: string, minLength: 1, maxLength: 4000 }
 *     responses:
 *       201: { description: Message sent }
 *       404: { description: Conversation not found or not a participant }
 */
router.get(
  '/:id/messages',
  validate({
    params: conversationIdParamsSchema.shape.params,
    query: messagesQuerySchema.shape.query,
  }),
  messageController.listMessages
);
router.post(
  '/:id/messages',
  validate({
    params: conversationIdParamsSchema.shape.params,
    body: sendMessageSchema.shape.body,
  }),
  messageController.sendMessage
);

/**
 * @openapi
 * /conversations/{id}/read:
 *   patch:
 *     tags: [Messaging]
 *     summary: Mark all incoming messages in a conversation as read
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ $ref: '#/components/parameters/PathId' }]
 *     responses:
 *       200: { description: Conversation marked read }
 *       404: { description: Conversation not found or not a participant }
 */
router.patch(
  '/:id/read',
  validate({ params: conversationIdParamsSchema.shape.params }),
  messageController.markConversationRead
);

export default router;
