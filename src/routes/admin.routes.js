import { Router } from 'express';
import * as adminController from '../controllers/admin.controller.js';
import * as productController from '../controllers/product.controller.js';
import * as orderController from '../controllers/order.controller.js';
import * as paymentController from '../controllers/payment.controller.js';
import * as reviewController from '../controllers/review.controller.js';
import * as reportController from '../controllers/report.controller.js';
import categoryAdminRouter from './category.routes.js';
import { authenticate } from '../middleware/auth.js';
import { authorize } from '../middleware/rbac.js';
import { validate } from '../middleware/validate.js';
import {
  adminListUsersQuerySchema,
  adminUserStatusSchema,
} from '../validators/user.validators.js';
import {
  adminUserIdParamsSchema,
  adminSalespeopleQuerySchema,
  salespersonIdParamsSchema,
  approveSalespersonSchema,
  rejectSalespersonSchema,
  suspendSalespersonSchema,
  updateSettingSchema,
  createAnnouncementSchema,
  auditLogQuerySchema,
  adminRefundListQuerySchema,
} from '../validators/admin.validators.js';
import {
  adminProductQuerySchema,
  productIdParamsSchema,
  moderationReasonSchema,
  unhideProductSchema,
} from '../validators/product.validators.js';
import {
  adminOrderQuerySchema,
  orderIdParamsSchema,
  updateOrderStatusSchema,
  adminRefundSchema,
  adminRefundActionSchema,
} from '../validators/order.validators.js';
import { adminReviewQuerySchema, moderateReviewSchema } from '../validators/review.validators.js';
import {
  adminReportQuerySchema,
  updateReportSchema,
} from '../validators/report.validators.js';

const router = Router();
router.use(authenticate, authorize('ADMIN'));

// ---------------------------------------------------------------- Users
/**
 * @openapi
 * /admin/users:
 *   get:
 *     tags: [Admin]
 *     summary: List and filter users
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { name: role, in: query, schema: { type: string, enum: [ADMIN, USER, SALESPERSON] } }
 *       - { name: status, in: query, schema: { type: string, enum: [ACTIVE, SUSPENDED] } }
 *       - { name: search, in: query, schema: { type: string } }
 *       - { $ref: '#/components/parameters/Page' }
 *       - { $ref: '#/components/parameters/Limit' }
 *     responses:
 *       200: { description: Paginated users }
 *       403: { $ref: '#/components/responses/Forbidden' }
 */
router.get(
  '/users',
  validate({ query: adminListUsersQuerySchema.shape.query }),
  adminController.listUsers
);

/**
 * @openapi
 * /admin/users/{id}:
 *   get:
 *     tags: [Admin]
 *     summary: Get a user with profile details
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ $ref: '#/components/parameters/PathId' }]
 *     responses:
 *       200: { description: User }
 *       404: { $ref: '#/components/responses/NotFound' }
 */
router.get(
  '/users/:id',
  validate({ params: adminUserIdParamsSchema.shape.params }),
  adminController.getUser
);

/**
 * @openapi
 * /admin/users/{id}/status:
 *   patch:
 *     tags: [Admin]
 *     summary: Activate or suspend a user (revokes refresh tokens)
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
 *               status: { type: string, enum: [ACTIVE, SUSPENDED] }
 *               reason: { type: string, maxLength: 500 }
 *     responses:
 *       200: { description: User status updated }
 *       400: { description: Admins cannot change their own status }
 */
router.patch(
  '/users/:id/status',
  validate({
    params: adminUserStatusSchema.shape.params,
    body: adminUserStatusSchema.shape.body,
  }),
  adminController.updateUserStatus
);

// ---------------------------------------------------------------- Salespeople
/**
 * @openapi
 * /admin/salespeople:
 *   get:
 *     tags: [Admin]
 *     summary: List salesperson applications/profiles
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { name: status, in: query, schema: { type: string, enum: [PENDING, APPROVED, REJECTED, SUSPENDED] } }
 *       - { name: search, in: query, schema: { type: string } }
 *       - { $ref: '#/components/parameters/Page' }
 *       - { $ref: '#/components/parameters/Limit' }
 *     responses:
 *       200: { description: Paginated salespeople }
 */
router.get(
  '/salespeople',
  validate({ query: adminSalespeopleQuerySchema.shape.query }),
  adminController.listSalespeople
);

/**
 * @openapi
 * /admin/salespeople/{id}:
 *   get:
 *     tags: [Admin]
 *     summary: Get a salesperson profile
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ $ref: '#/components/parameters/PathId' }]
 *     responses:
 *       200: { description: Salesperson }
 *       404: { $ref: '#/components/responses/NotFound' }
 */
router.get(
  '/salespeople/:id',
  validate({ params: salespersonIdParamsSchema.shape.params }),
  adminController.getSalesperson
);

/**
 * @openapi
 * /admin/salespeople/{id}/approve:
 *   patch:
 *     tags: [Admin]
 *     summary: Approve a PENDING salesperson application
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ $ref: '#/components/parameters/PathId' }]
 *     requestBody:
 *       required: false
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               commissionRate: { type: number, minimum: 0, maximum: 1 }
 *     responses:
 *       200: { description: Salesperson approved }
 *       409: { description: Application is not pending }
 */
router.patch(
  '/salespeople/:id/approve',
  validate({
    params: approveSalespersonSchema.shape.params,
    body: approveSalespersonSchema.shape.body,
  }),
  adminController.approveSalesperson
);

/**
 * @openapi
 * /admin/salespeople/{id}/reject:
 *   patch:
 *     tags: [Admin]
 *     summary: Reject a PENDING salesperson application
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
 *               reason: { type: string }
 *     responses:
 *       200: { description: Application rejected }
 */
router.patch(
  '/salespeople/:id/reject',
  validate({
    params: rejectSalespersonSchema.shape.params,
    body: rejectSalespersonSchema.shape.body,
  }),
  adminController.rejectSalesperson
);

/**
 * @openapi
 * /admin/salespeople/{id}/suspend:
 *   patch:
 *     tags: [Admin]
 *     summary: Suspend an approved salesperson and their linked user account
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
 *               reason: { type: string }
 *     responses:
 *       200: { description: Salesperson suspended }
 */
router.patch(
  '/salespeople/:id/suspend',
  validate({
    params: suspendSalespersonSchema.shape.params,
    body: suspendSalespersonSchema.shape.body,
  }),
  adminController.suspendSalesperson
);

/**
 * @openapi
 * /admin/salespeople/{id}/reactivate:
 *   patch:
 *     tags: [Admin]
 *     summary: Reactivate a suspended salesperson
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ $ref: '#/components/parameters/PathId' }]
 *     responses:
 *       200: { description: Salesperson reactivated }
 */
router.patch(
  '/salespeople/:id/reactivate',
  validate({ params: salespersonIdParamsSchema.shape.params }),
  adminController.reactivateSalesperson
);

// ---------------------------------------------------------------- Products
/**
 * @openapi
 * /admin/products:
 *   get:
 *     tags: [Admin]
 *     summary: List all products including drafts, hidden and archived
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { name: status, in: query, schema: { type: string, enum: [DRAFT, PENDING, APPROVED, REJECTED, SOLD, ARCHIVED] } }
 *       - { name: sellerId, in: query, schema: { type: string } }
 *       - { name: categoryId, in: query, schema: { type: string } }
 *       - { name: isHidden, in: query, schema: { type: boolean } }
 *       - { name: search, in: query, schema: { type: string } }
 *       - { $ref: '#/components/parameters/Page' }
 *       - { $ref: '#/components/parameters/Limit' }
 *     responses:
 *       200: { description: Paginated products }
 */
router.get(
  '/products',
  validate({ query: adminProductQuerySchema.shape.query }),
  productController.adminListProducts
);

/**
 * @openapi
 * /admin/products/{id}:
 *   get:
 *     tags: [Admin]
 *     summary: Get full product details with moderation history
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ $ref: '#/components/parameters/PathId' }]
 *     responses:
 *       200: { description: Product }
 *       404: { $ref: '#/components/responses/NotFound' }
 *   delete:
 *     tags: [Admin]
 *     summary: Archive/remove a product as admin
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
 *               reason: { type: string }
 *     responses:
 *       200: { description: Product archived }
 */
router.get(
  '/products/:id',
  validate({ params: productIdParamsSchema.shape.params }),
  productController.adminGetProduct
);
router.delete(
  '/products/:id',
  validate({
    params: moderationReasonSchema.shape.params,
    body: moderationReasonSchema.shape.body,
  }),
  productController.adminDeleteProduct
);

/**
 * @openapi
 * /admin/products/{id}/approve:
 *   patch:
 *     tags: [Admin]
 *     summary: Approve a PENDING product so it becomes publicly visible
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ $ref: '#/components/parameters/PathId' }]
 *     responses:
 *       200: { description: Product approved }
 *       422: { description: Product is not eligible for approval }
 */
router.patch(
  '/products/:id/approve',
  validate({ params: productIdParamsSchema.shape.params }),
  productController.approveProduct
);

/**
 * @openapi
 * /admin/products/{id}/reject:
 *   patch:
 *     tags: [Admin]
 *     summary: Reject a PENDING product with a reason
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
 *               reason: { type: string }
 *     responses:
 *       200: { description: Product rejected }
 */
router.patch(
  '/products/:id/reject',
  validate({
    params: moderationReasonSchema.shape.params,
    body: moderationReasonSchema.shape.body,
  }),
  productController.rejectProduct
);

/**
 * @openapi
 * /admin/products/{id}/hide:
 *   patch:
 *     tags: [Admin]
 *     summary: Temporarily hide an approved product from the marketplace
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
 *               reason: { type: string }
 *     responses:
 *       200: { description: Product hidden }
 */
router.patch(
  '/products/:id/hide',
  validate({
    params: moderationReasonSchema.shape.params,
    body: moderationReasonSchema.shape.body,
  }),
  productController.hideProduct
);

/**
 * @openapi
 * /admin/products/{id}/unhide:
 *   patch:
 *     tags: [Admin]
 *     summary: Restore a hidden product to public visibility
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ $ref: '#/components/parameters/PathId' }]
 *     requestBody:
 *       required: false
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               reason: { type: string }
 *     responses:
 *       200: { description: Product restored }
 */
router.patch(
  '/products/:id/unhide',
  validate({
    params: unhideProductSchema.shape.params,
    body: unhideProductSchema.shape.body,
  }),
  productController.unhideProduct
);

// ---------------------------------------------------------------- Categories
router.use('/categories', categoryAdminRouter);

// ---------------------------------------------------------------- Orders / Refunds
/**
 * @openapi
 * /admin/orders:
 *   get:
 *     tags: [Admin]
 *     summary: List all orders with filters
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { name: status, in: query, schema: { $ref: '#/components/schemas/OrderStatus' } }
 *       - { name: paymentStatus, in: query, schema: { type: string, enum: [PENDING, PAID, FAILED, REFUNDED, PARTIALLY_REFUNDED] } }
 *       - { name: buyerId, in: query, schema: { type: string } }
 *       - { name: sellerId, in: query, schema: { type: string } }
 *       - { name: search, in: query, schema: { type: string } }
 *       - { $ref: '#/components/parameters/Page' }
 *       - { $ref: '#/components/parameters/Limit' }
 *     responses:
 *       200: { description: Paginated orders }
 */
router.get(
  '/orders',
  validate({ query: adminOrderQuerySchema.shape.query }),
  orderController.listAdminOrders
);

/**
 * @openapi
 * /admin/orders/{id}:
 *   get:
 *     tags: [Admin]
 *     summary: Get any order with full history and payments
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ $ref: '#/components/parameters/PathId' }]
 *     responses:
 *       200: { description: Order }
 *       404: { $ref: '#/components/responses/NotFound' }
 */
router.get(
  '/orders/:id',
  validate({ params: orderIdParamsSchema.shape.params }),
  orderController.getAdminOrder
);

/**
 * @openapi
 * /admin/orders/{id}/status:
 *   patch:
 *     tags: [Admin]
 *     summary: Override an order status as admin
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
 *       409: { description: Status transition not allowed }
 */
router.patch(
  '/orders/:id/status',
  validate({
    params: updateOrderStatusSchema.shape.params,
    body: updateOrderStatusSchema.shape.body,
  }),
  orderController.updateAdminOrderStatus
);

/**
 * @openapi
 * /admin/orders/{id}/refunds:
 *   post:
 *     tags: [Admin]
 *     summary: Create a refund request for an order (full or partial)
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
 *               amount: { type: number, minimum: 0.01 }
 *               reason: { type: string }
 *     responses:
 *       201: { description: Refund created in PENDING status }
 *       422: { description: Refund amount exceeds refundable amount }
 */
router.post(
  '/orders/:id/refunds',
  validate({
    params: adminRefundSchema.shape.params,
    body: adminRefundSchema.shape.body,
  }),
  paymentController.createRefund
);

/**
 * @openapi
 * /admin/refunds:
 *   get:
 *     tags: [Admin]
 *     summary: List refunds (filter by status or order)
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { name: status, in: query, schema: { type: string, enum: [PENDING, APPROVED, PROCESSING, REJECTED, PROCESSED] } }
 *       - { name: orderId, in: query, schema: { type: string } }
 *       - { $ref: '#/components/parameters/Page' }
 *       - { $ref: '#/components/parameters/Limit' }
 *     responses:
 *       200: { description: Paginated refunds }
 */
router.get(
  '/refunds',
  validate({ query: adminRefundListQuerySchema.shape.query }),
  paymentController.listRefunds
);

/**
 * @openapi
 * /admin/refunds/{id}:
 *   patch:
 *     tags: [Admin]
 *     summary: Approve, reject or process a refund; stale PROCESSING claims are recovered after lease timeout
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
 *               status: { type: string, enum: [APPROVED, REJECTED, PROCESSED] }
 *               note: { type: string, maxLength: 500 }
 *     responses:
 *       200: { description: Refund updated }
 *       409: { description: Invalid refund status transition, active PROCESSING lease or fenced processing conflict }
 */
router.patch(
  '/refunds/:id',
  validate({
    params: adminRefundActionSchema.shape.params,
    body: adminRefundActionSchema.shape.body,
  }),
  paymentController.updateRefund
);

// ---------------------------------------------------------------- Reviews
/**
 * @openapi
 * /admin/reviews:
 *   get:
 *     tags: [Admin]
 *     summary: List product reviews for moderation
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { name: status, in: query, schema: { type: string, enum: [PENDING, APPROVED, REJECTED] } }
 *       - { name: productId, in: query, schema: { type: string } }
 *       - { $ref: '#/components/parameters/Page' }
 *       - { $ref: '#/components/parameters/Limit' }
 *     responses:
 *       200: { description: Paginated reviews }
 */
router.get(
  '/reviews',
  validate({ query: adminReviewQuerySchema.shape.query }),
  reviewController.adminListReviews
);

/**
 * @openapi
 * /admin/reviews/{id}:
 *   patch:
 *     tags: [Admin]
 *     summary: Approve or reject a review and recalculate product rating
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
 *               status: { type: string, enum: [APPROVED, REJECTED] }
 *               reason: { type: string }
 *     responses:
 *       200: { description: Review moderated }
 *       409: { description: Review already moderated }
 */
router.patch(
  '/reviews/:id',
  validate({
    params: moderateReviewSchema.shape.params,
    body: moderateReviewSchema.shape.body,
  }),
  reviewController.moderateReview
);

// ---------------------------------------------------------------- Reports
/**
 * @openapi
 * /admin/reports:
 *   get:
 *     tags: [Admin]
 *     summary: List abuse reports
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { name: status, in: query, schema: { type: string, enum: [OPEN, REVIEWING, RESOLVED, DISMISSED] } }
 *       - { name: targetType, in: query, schema: { type: string, enum: [PRODUCT, SALESPERSON, ORDER, USER] } }
 *       - { $ref: '#/components/parameters/Page' }
 *       - { $ref: '#/components/parameters/Limit' }
 *     responses:
 *       200: { description: Paginated reports }
 */
router.get(
  '/reports',
  validate({ query: adminReportQuerySchema.shape.query }),
  reportController.adminListReports
);

/**
 * @openapi
 * /admin/reports/{id}:
 *   patch:
 *     tags: [Admin]
 *     summary: Update a report's handling status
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
 *               status: { type: string, enum: [OPEN, REVIEWING, RESOLVED, DISMISSED] }
 *               resolutionNote: { type: string, maxLength: 2000 }
 *     responses:
 *       200: { description: Report updated }
 */
router.patch(
  '/reports/:id',
  validate({
    params: updateReportSchema.shape.params,
    body: updateReportSchema.shape.body,
  }),
  reportController.adminUpdateReport
);

// ---------------------------------------------------------------- Stats / settings / announcements / audit
/**
 * @openapi
 * /admin/stats:
 *   get:
 *     tags: [Admin]
 *     summary: Platform statistics (users, orders, revenue, refunds)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Statistics }
 */
router.get('/stats', adminController.getStats);

/**
 * @openapi
 * /admin/settings:
 *   get:
 *     tags: [Admin]
 *     summary: List platform settings with defaults applied
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Settings }
 */
router.get('/settings', adminController.listSettings);

/**
 * @openapi
 * /admin/settings/{key}:
 *   patch:
 *     tags: [Admin]
 *     summary: Update a platform setting (value is validated per key)
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - name: key
 *         in: path
 *         required: true
 *         schema: { type: string, example: commission_rate }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [value]
 *             properties:
 *               value: {}
 *               description: { type: string, maxLength: 300 }
 *     responses:
 *       200: { description: Setting updated }
 *       422: { description: Invalid value for this setting }
 */
router.patch(
  '/settings/:key',
  validate({
    params: updateSettingSchema.shape.params,
    body: updateSettingSchema.shape.body,
  }),
  adminController.updateSetting
);

/**
 * @openapi
 * /admin/announcements:
 *   post:
 *     tags: [Admin]
 *     summary: Broadcast an announcement notification to an audience
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [title, body]
 *             properties:
 *               title: { type: string }
 *               body: { type: string }
 *               audience: { type: string, enum: [ALL, USER, SALESPERSON], default: ALL }
 *     responses:
 *       201: { description: Announcement sent }
 */
router.post(
  '/announcements',
  validate({ body: createAnnouncementSchema.shape.body }),
  adminController.createAnnouncement
);

/**
 * @openapi
 * /admin/audit-logs:
 *   get:
 *     tags: [Admin]
 *     summary: Query administrative audit logs
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { name: actorId, in: query, schema: { type: string } }
 *       - { name: action, in: query, schema: { type: string } }
 *       - { name: entityType, in: query, schema: { type: string } }
 *       - { name: entityId, in: query, schema: { type: string } }
 *       - { name: from, in: query, schema: { type: string, format: date-time } }
 *       - { name: to, in: query, schema: { type: string, format: date-time } }
 *       - { $ref: '#/components/parameters/Page' }
 *       - { $ref: '#/components/parameters/Limit' }
 *     responses:
 *       200: { description: Paginated audit logs }
 */
router.get(
  '/audit-logs',
  validate({ query: auditLogQuerySchema.shape.query }),
  adminController.listAuditLogs
);

export default router;
