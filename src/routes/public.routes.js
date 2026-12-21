import { Router } from 'express';
import * as categoryController from '../controllers/category.controller.js';
import * as productController from '../controllers/product.controller.js';
import * as reviewController from '../controllers/review.controller.js';
import * as salespersonController from '../controllers/salesperson.controller.js';
import * as settingsController from '../controllers/settings.controller.js';
import { optionalAuthenticate } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { productIdParamsSchema, publicProductQuerySchema } from '../validators/product.validators.js';
import { productReviewsQuerySchema } from '../validators/review.validators.js';

const router = Router();

/**
 * @openapi
 * /categories:
 *   get:
 *     tags: [Public]
 *     summary: List active categories
 *     responses:
 *       200: { description: Categories }
 */
router.get('/categories', categoryController.listCategories);

/**
 * @openapi
 * /categories/{id}:
 *   get:
 *     tags: [Public]
 *     summary: Get an active category by id or slug
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         schema: { type: string }
 *         description: Category id or slug
 *     responses:
 *       200: { description: Category }
 *       404: { $ref: '#/components/responses/NotFound' }
 */
router.get('/categories/:id', categoryController.getCategory);

/**
 * @openapi
 * /products:
 *   get:
 *     tags: [Public]
 *     summary: Browse public products (approved, visible, available and in stock)
 *     parameters:
 *       - { name: q, in: query, schema: { type: string }, description: Full-text search }
 *       - { name: categoryId, in: query, schema: { type: string } }
 *       - { name: category, in: query, schema: { type: string }, description: Category id or slug }
 *       - { name: sellerId, in: query, schema: { type: string } }
 *       - { name: condition, in: query, schema: { type: string, enum: [LIKE_NEW, EXCELLENT, GOOD, FAIR] } }
 *       - { name: location, in: query, schema: { type: string } }
 *       - { name: minPrice, in: query, schema: { type: number } }
 *       - { name: maxPrice, in: query, schema: { type: number } }
 *       - { name: availability, in: query, schema: { type: boolean } }
 *       - { name: negotiable, in: query, schema: { type: boolean } }
 *       - { name: minRating, in: query, schema: { type: number } }
 *       - { name: sort, in: query, schema: { type: string, enum: [newest, oldest, price-asc, price-desc, rating-desc, popular] } }
 *       - { $ref: '#/components/parameters/Page' }
 *       - { $ref: '#/components/parameters/Limit' }
 *     responses:
 *       200: { description: Paginated products }
 */
router.get(
  '/products',
  validate({ query: publicProductQuerySchema.shape.query }),
  productController.listProducts
);

/**
 * @openapi
 * /products/{id}:
 *   get:
 *     tags: [Public]
 *     summary: Get a public product (approved and visible)
 *     description: Sending a Bearer token marks the product as viewed and reports whether it is wishlisted by the user.
 *     parameters: [{ $ref: '#/components/parameters/PathId' }]
 *     responses:
 *       200: { description: Product }
 *       404: { $ref: '#/components/responses/NotFound' }
 */
router.get(
  '/products/:id',
  optionalAuthenticate,
  validate({ params: productIdParamsSchema.shape.params }),
  productController.getProduct
);

/**
 * @openapi
 * /products/{id}/reviews:
 *   get:
 *     tags: [Public]
 *     summary: List approved reviews for a product
 *     parameters:
 *       - $ref: '#/components/parameters/PathId'
 *       - { $ref: '#/components/parameters/Page' }
 *       - { $ref: '#/components/parameters/Limit' }
 *     responses:
 *       200: { description: Paginated reviews }
 *       404: { $ref: '#/components/responses/NotFound' }
 */
router.get(
  '/products/:id/reviews',
  validate({ query: productReviewsQuerySchema.shape.query }),
  reviewController.listProductReviews
);

/**
 * @openapi
 * /salespeople/{id}:
 *   get:
 *     tags: [Public]
 *     summary: Get a public approved salesperson storefront (id or seller user id)
 *     parameters: [{ $ref: '#/components/parameters/PathId' }]
 *     responses:
 *       200: { description: Public salesperson profile }
 *       404: { $ref: '#/components/responses/NotFound' }
 */
router.get('/salespeople/:id', salespersonController.getPublicSalesperson);

/**
 * @openapi
 * /settings/public:
 *   get:
 *     tags: [Public]
 *     summary: Get public marketplace settings (delivery fee, free-delivery threshold, return window)
 *     responses:
 *       200: { description: Public settings }
 */
router.get('/settings/public', settingsController.getPublicSettings);

export default router;
