import { Router } from 'express';
import * as orderController from '../controllers/order.controller.js';
import * as paymentController from '../controllers/payment.controller.js';
import { authenticate } from '../middleware/auth.js';
import { authorize } from '../middleware/rbac.js';
import { validate } from '../middleware/validate.js';
import {
  orderIdParamsSchema,
  orderListQuerySchema,
  cancelOrderSchema,
  returnRequestSchema,
  disputeOrderSchema,
  initiateOnlinePaymentSchema,
} from '../validators/order.validators.js';

const router = Router();
router.use(authenticate);

/**
 * @openapi
 * /orders:
 *   get:
 *     tags: [Orders]
 *     summary: List the customer's orders
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { name: status, in: query, schema: { $ref: '#/components/schemas/OrderStatus' } }
 *       - { name: paymentStatus, in: query, schema: { type: string, enum: [PENDING, PAID, FAILED, REFUNDED, PARTIALLY_REFUNDED] } }
 *       - { name: search, in: query, schema: { type: string } }
 *       - { $ref: '#/components/parameters/Page' }
 *       - { $ref: '#/components/parameters/Limit' }
 *     responses:
 *       200: { description: Orders }
 *       403: { $ref: '#/components/responses/Forbidden' }
 */
router.get(
  '/',
  authorize('USER'),
  validate({ query: orderListQuerySchema.shape.query }),
  orderController.listBuyerOrders
);

/**
 * @openapi
 * /orders/{id}:
 *   get:
 *     tags: [Orders]
 *     summary: Get an owned order with items, payment summary and status history
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ $ref: '#/components/parameters/PathId' }]
 *     responses:
 *       200: { description: Order }
 *       404: { $ref: '#/components/responses/NotFound' }
 */
router.get(
  '/:id',
  authorize('USER'),
  validate({ params: orderIdParamsSchema.shape.params }),
  orderController.getBuyerOrder
);

/**
 * @openapi
 * /orders/{id}/cancel:
 *   post:
 *     tags: [Orders]
 *     summary: Cancel a PENDING or CONFIRMED order
 *     description: Stock is restored. A PENDING refund is created automatically when the order was already paid.
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ $ref: '#/components/parameters/PathId' }]
 *     requestBody:
 *       required: false
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               reason: { type: string, maxLength: 500 }
 *     responses:
 *       200: { description: Order cancelled }
 *       409: { description: Order cannot be cancelled in its current status }
 */
router.post(
  '/:id/cancel',
  authorize('USER'),
  validate({ params: cancelOrderSchema.shape.params, body: cancelOrderSchema.shape.body }),
  orderController.cancelBuyerOrder
);

/**
 * @openapi
 * /orders/{id}/confirm-delivery:
 *   post:
 *     tags: [Orders]
 *     summary: Confirm that the order was delivered
 *     description: Allowed for SHIPPED or OUT_FOR_DELIVERY orders. COD orders are marked as paid on delivery; ONLINE orders must be paid.
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ $ref: '#/components/parameters/PathId' }]
 *     responses:
 *       200: { description: Delivery confirmed }
 *       409: { description: Invalid status or online payment not completed }
 */
router.post(
  '/:id/confirm-delivery',
  authorize('USER'),
  validate({ params: orderIdParamsSchema.shape.params }),
  orderController.confirmBuyerDelivery
);

/**
 * @openapi
 * /orders/{id}/return:
 *   post:
 *     tags: [Orders]
 *     summary: Request a return for a delivered order within the return window
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ $ref: '#/components/parameters/PathId' }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [reason]
 *             properties:
 *               reason: { type: string, minLength: 5, maxLength: 1000 }
 *     responses:
 *       200: { description: Return requested }
 *       422: { description: Return window expired or order not eligible }
 */
router.post(
  '/:id/return',
  authorize('USER'),
  validate({ params: returnRequestSchema.shape.params, body: returnRequestSchema.shape.body }),
  orderController.requestBuyerReturn
);

/**
 * @openapi
 * /orders/{id}/dispute:
 *   post:
 *     tags: [Orders]
 *     summary: Dispute an active order
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ $ref: '#/components/parameters/PathId' }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [reason]
 *             properties:
 *               reason: { type: string, minLength: 3, maxLength: 1000 }
 *     responses:
 *       200: { description: Order marked DISPUTED }
 *       409: { description: Order cannot be disputed in its current status }
 */
router.post(
  '/:id/dispute',
  authorize('USER'),
  validate({ params: disputeOrderSchema.shape.params, body: disputeOrderSchema.shape.body }),
  orderController.disputeBuyerOrder
);

/**
 * @openapi
 * /orders/{id}/payments/online:
 *   post:
 *     tags: [Payments]
 *     summary: Initiate (or reuse) an online payment session for an unpaid order
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ $ref: '#/components/parameters/PathId' }]
 *     responses:
 *       200: { description: Existing pending payment session returned }
 *       201: { description: Payment session created with provider redirect URL }
 *       503: { description: No online payment provider configured }
 */
router.post(
  '/:id/payments/online',
  authorize('USER'),
  validate({ params: initiateOnlinePaymentSchema.shape.params }),
  paymentController.initiateOnlinePayment
);

/**
 * @openapi
 * /orders/{id}/payments:
 *   get:
 *     tags: [Payments]
 *     summary: List payments for an order (buyer, owning seller or admin)
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ $ref: '#/components/parameters/PathId' }]
 *     responses:
 *       200: { description: Payments }
 *       404: { $ref: '#/components/responses/NotFound' }
 */
router.get(
  '/:id/payments',
  validate({ params: orderIdParamsSchema.shape.params }),
  paymentController.listOrderPayments
);

export default router;
