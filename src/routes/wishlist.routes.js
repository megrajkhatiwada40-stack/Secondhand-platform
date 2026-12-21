import { Router } from 'express';
import * as wishlistController from '../controllers/wishlist.controller.js';
import { authenticate } from '../middleware/auth.js';
import { authorize } from '../middleware/rbac.js';
import { validate } from '../middleware/validate.js';
import {
  wishlistItemSchema,
  wishlistItemParamsSchema,
} from '../validators/cart.validators.js';

const router = Router();
router.use(authenticate, authorize('USER'));

/**
 * @openapi
 * /wishlist:
 *   get:
 *     tags: [Wishlist]
 *     summary: Get the customer's wishlist
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Wishlist }
 */
router.get('/', wishlistController.getWishlist);

/**
 * @openapi
 * /wishlist/items:
 *   post:
 *     tags: [Wishlist]
 *     summary: Add a product to the wishlist (idempotent)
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
 *     responses:
 *       201: { description: Added or already present }
 *       404: { description: Product not available }
 */
router.post(
  '/items',
  validate({ body: wishlistItemSchema.shape.body }),
  wishlistController.addWishlistItem
);

/**
 * @openapi
 * /wishlist/items/{productId}:
 *   delete:
 *     tags: [Wishlist]
 *     summary: Remove a product from the wishlist
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - name: productId
 *         in: path
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200: { description: Removed }
 *       404: { description: Not in wishlist }
 */
router.delete(
  '/items/:productId',
  validate({ params: wishlistItemParamsSchema.shape.params }),
  wishlistController.removeWishlistItem
);

export default router;
