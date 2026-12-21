import { Router } from 'express';
import * as reviewController from '../controllers/review.controller.js';
import { authenticate } from '../middleware/auth.js';
import { authorize } from '../middleware/rbac.js';
import { validate } from '../middleware/validate.js';
import { createReviewSchema } from '../validators/review.validators.js';

const router = Router();
router.use(authenticate);

/**
 * @openapi
 * /reviews:
 *   post:
 *     tags: [Reviews]
 *     summary: Review a delivered order item (customer must have purchased the product)
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [orderItemId, rating]
 *             properties:
 *               orderItemId: { type: string }
 *               rating: { type: integer, minimum: 1, maximum: 5 }
 *               comment: { type: string, maxLength: 2000 }
 *     responses:
 *       201: { description: Review submitted (PENDING by default) }
 *       409: { description: Already reviewed this item/product }
 *       422: { description: Order item not delivered or does not belong to the customer }
 */
router.post(
  '/',
  authorize('USER'),
  validate({ body: createReviewSchema.shape.body }),
  reviewController.createReview
);

export default router;
