import { Router } from 'express';
import * as productController from '../controllers/product.controller.js';
import * as orderController from '../controllers/order.controller.js';
import * as salespersonController from '../controllers/salesperson.controller.js';
import { authenticate, requireApprovedSalesperson } from '../middleware/auth.js';
import { authorize } from '../middleware/rbac.js';
import { validate } from '../middleware/validate.js';
import { updateSalespersonProfileSchema } from '../validators/auth.validators.js';
import {
  createProductSchema,
  updateProductSchema,
  productIdParamsSchema,
  updateStockSchema,
  salespersonProductQuerySchema,
} from '../validators/product.validators.js';
import { orderIdParamsSchema, updateOrderStatusSchema } from '../validators/order.validators.js';
import { sellerOrderQuerySchema } from '../validators/admin.validators.js';

const router = Router();
router.use(authenticate, authorize('SALESPERSON'));

/**
 * @openapi
 * /seller/profile:
 *   get:
 *     tags: [Seller]
 *     summary: Get the current salesperson's profile (any approval status)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Salesperson profile }
 *   patch:
 *     tags: [Seller]
 *     summary: Update the current salesperson's store/profile details
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               businessName: { type: string }
 *               businessAddress: { type: string }
 *               city: { type: string }
 *               description: { type: string, nullable: true }
 *               verificationDocuments: { type: array, items: { type: string, format: uri } }
 *     responses:
 *       200: { description: Profile updated }
 */
router.get('/profile', salespersonController.getMyProfile);
router.patch(
  '/profile',
  validate({ body: updateSalespersonProfileSchema.shape.body }),
  salespersonController.updateMyProfile
);

/**
 * @openapi
 * /seller/profile/submit:
 *   post:
 *     tags: [Seller]
 *     summary: Submit a DRAFT or REJECTED salesperson profile for admin review
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Profile submitted (PENDING) }
 *       409: { description: Profile cannot be submitted in its current status }
 *       422: { description: Missing required verification fields }
 */
router.post('/profile/submit', salespersonController.submitMyProfile);

/**
 * @openapi
 * /seller/dashboard:
 *   get:
 *     tags: [Seller]
 *     summary: Get seller dashboard counts and revenue summary
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Dashboard summary }
 */
router.get('/dashboard', salespersonController.getMyDashboard);

/**
 * @openapi
 * /seller/earnings:
 *   get:
 *     tags: [Seller]
 *     summary: Get seller earnings summary (net after commission)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Earnings summary }
 */
router.get('/earnings', salespersonController.getMyEarnings);

// All routes below require an APPROVED salesperson profile.
router.use('/products', requireApprovedSalesperson);
router.use('/orders', requireApprovedSalesperson);

/**
 * @openapi
 * /seller/products:
 *   get:
 *     tags: [Seller]
 *     summary: List the approved seller's own products
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { name: status, in: query, schema: { type: string, enum: [DRAFT, PENDING, APPROVED, REJECTED, SOLD, ARCHIVED] } }
 *       - { name: search, in: query, schema: { type: string } }
 *       - { $ref: '#/components/parameters/Page' }
 *       - { $ref: '#/components/parameters/Limit' }
 *     responses:
 *       200: { description: Paginated products }
 *       403: { description: Salesperson not approved }
 *   post:
 *     tags: [Seller]
 *     summary: Create a product as DRAFT
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/ProductInput' }
 *     responses:
 *       201: { description: Draft product created }
 *       422: { $ref: '#/components/responses/ValidationFailed' }
 */
router.get(
  '/products',
  validate({ query: salespersonProductQuerySchema.shape.query }),
  productController.listSellerProducts
);
router.post(
  '/products',
  validate({ body: createProductSchema.shape.body }),
  productController.createProduct
);

/**
 * @openapi
 * /seller/products/{id}:
 *   get:
 *     tags: [Seller]
 *     summary: Get an owned product
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ $ref: '#/components/parameters/PathId' }]
 *     responses:
 *       200: { description: Product }
 *       404: { $ref: '#/components/responses/NotFound' }
 *   patch:
 *     tags: [Seller]
 *     summary: Update an owned product (content changes on an APPROVED product re-enter PENDING)
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ $ref: '#/components/parameters/PathId' }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/ProductInput' }
 *     responses:
 *       200: { description: Product updated }
 *       409: { description: Product cannot be edited in its current status }
 *   delete:
 *     tags: [Seller]
 *     summary: Soft-delete an owned product (archived)
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ $ref: '#/components/parameters/PathId' }]
 *     responses:
 *       200: { description: Product archived }
 */
router.get(
  '/products/:id',
  validate({ params: productIdParamsSchema.shape.params }),
  productController.getSellerProduct
);
router.patch(
  '/products/:id',
  validate({
    params: updateProductSchema.shape.params,
    body: updateProductSchema.shape.body,
  }),
  productController.updateProduct
);
router.delete(
  '/products/:id',
  validate({ params: productIdParamsSchema.shape.params }),
  productController.deleteSellerProduct
);

/**
 * @openapi
 * /seller/products/{id}/submit:
 *   post:
 *     tags: [Seller]
 *     summary: Submit a DRAFT or REJECTED product for moderation
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ $ref: '#/components/parameters/PathId' }]
 *     responses:
 *       200: { description: Product submitted (PENDING) }
 *       422: { description: Requires stock >= 1, at least one image and an active category }
 */
router.post(
  '/products/:id/submit',
  validate({ params: productIdParamsSchema.shape.params }),
  productController.submitProduct
);

/**
 * @openapi
 * /seller/products/{id}/stock:
 *   patch:
 *     tags: [Seller]
 *     summary: Update stock and availability of an approved product
 *     description: Setting stock to 0 marks the product SOLD.
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ $ref: '#/components/parameters/PathId' }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [stock]
 *             properties:
 *               stock: { type: integer, minimum: 0, maximum: 9999 }
 *               availability: { type: boolean }
 *     responses:
 *       200: { description: Stock updated }
 */
router.patch(
  '/products/:id/stock',
  validate({
    params: updateStockSchema.shape.params,
    body: updateStockSchema.shape.body,
  }),
  productController.updateProductStock
);

/**
 * @openapi
 * /seller/products/{id}/stats:
 *   get:
 *     tags: [Seller]
 *     summary: Get sales/views statistics for an owned product
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ $ref: '#/components/parameters/PathId' }]
 *     responses:
 *       200: { description: Product statistics }
 */
router.get(
  '/products/:id/stats',
  validate({ params: productIdParamsSchema.shape.params }),
  productController.getSellerProductStats
);

/**
 * @openapi
 * /seller/orders:
 *   get:
 *     tags: [Seller]
 *     summary: List orders containing the seller's items
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { name: status, in: query, schema: { $ref: '#/components/schemas/OrderStatus' } }
 *       - { name: search, in: query, schema: { type: string } }
 *       - { $ref: '#/components/parameters/Page' }
 *       - { $ref: '#/components/parameters/Limit' }
 *     responses:
 *       200: { description: Paginated orders }
 */
router.get(
  '/orders',
  validate({ query: sellerOrderQuerySchema.shape.query }),
  orderController.listSellerOrders
);

/**
 * @openapi
 * /seller/orders/{id}:
 *   get:
 *     tags: [Seller]
 *     summary: Get an order that contains the seller's items
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ $ref: '#/components/parameters/PathId' }]
 *     responses:
 *       200: { description: Order }
 *       404: { $ref: '#/components/responses/NotFound' }
 */
router.get(
  '/orders/:id',
  validate({ params: orderIdParamsSchema.shape.params }),
  orderController.getSellerOrder
);

/**
 * @openapi
 * /seller/orders/{id}/status:
 *   patch:
 *     tags: [Seller]
 *     summary: Advance an order status as the fulfilling seller
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ $ref: '#/components/parameters/PathId' }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [status]
 *             properties:
 *               status: { $ref: '#/components/schemas/OrderStatus' }
 *               note: { type: string, maxLength: 500 }
 *     responses:
 *       200: { description: Order status updated }
 *       409: { description: Invalid transition }
 */
router.patch(
  '/orders/:id/status',
  validate({
    params: updateOrderStatusSchema.shape.params,
    body: updateOrderStatusSchema.shape.body,
  }),
  orderController.updateSellerOrderStatus
);

export default router;
