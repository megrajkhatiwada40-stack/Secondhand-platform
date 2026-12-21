import { Router } from 'express';
import * as cartController from '../controllers/cart.controller.js';
import { authenticate } from '../middleware/auth.js';
import { authorize } from '../middleware/rbac.js';
import { validate } from '../middleware/validate.js';
import {
  addCartItemSchema,
  updateCartItemSchema,
  cartItemParamsSchema,
  checkoutSchema,
} from '../validators/cart.validators.js';

const router = Router();
router.use(authenticate, authorize('USER'));

/**
 * @openapi
 * /cart:
 *   get:
 *     tags: [Cart]
 *     summary: Get the customer's cart with server-side availability and totals
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Cart }
 *   delete:
 *     tags: [Cart]
 *     summary: Remove all items from the cart
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Cart cleared }
 */
router.get('/', cartController.getCart);
router.delete('/', cartController.clearCart);

/**
 * @openapi
 * /cart/items:
 *   post:
 *     tags: [Cart]
 *     summary: Add a product to the cart (validates availability and stock)
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [productId]
 *             properties:
 *               productId: { type: string }
 *               quantity: { type: integer, minimum: 1, maximum: 99, default: 1 }
 *     responses:
 *       200: { description: Cart with updated items }
 *       422: { description: Product unavailable or insufficient stock }
 */
router.post('/items', validate({ body: addCartItemSchema.shape.body }), cartController.addCartItem);

/**
 * @openapi
 * /cart/items/{id}:
 *   patch:
 *     tags: [Cart]
 *     summary: Update the quantity of an owned cart item
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ $ref: '#/components/parameters/PathId' }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [quantity]
 *             properties:
 *               quantity: { type: integer, minimum: 1, maximum: 99 }
 *     responses:
 *       200: { description: Cart updated }
 *       404: { description: Cart item not found }
 *   delete:
 *     tags: [Cart]
 *     summary: Remove an owned cart item
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ $ref: '#/components/parameters/PathId' }]
 *     responses:
 *       200: { description: Cart updated }
 */
router.patch(
  '/items/:id',
  validate({ params: updateCartItemSchema.shape.params, body: updateCartItemSchema.shape.body }),
  cartController.updateCartItem
);
router.delete(
  '/items/:id',
  validate({ params: cartItemParamsSchema.shape.params }),
  cartController.removeCartItem
);

/**
 * @openapi
 * /cart/checkout:
 *   post:
 *     tags: [Cart]
 *     summary: Place orders from the cart (one order per seller)
 *     description: >
 *       Prices, delivery fees and commissions are recalculated on the server.
 *       Inventory is reserved inside a transaction with row locks to prevent overselling.
 *       Send an `Idempotency-Key` header (or body `idempotencyKey`) to make retries safe.
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - name: Idempotency-Key
 *         in: header
 *         schema: { type: string, minLength: 8, maxLength: 120 }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/CheckoutInput' }
 *     responses:
 *       201: { description: Orders created }
 *       200: { description: Replay of a previously completed checkout }
 *       409: { description: Idempotency key reuse or in-progress checkout }
 *       422: { description: Cart empty or an item is unavailable }
 */
router.post('/checkout', validate({ body: checkoutSchema.shape.body }), cartController.submitCheckout);

export default router;
