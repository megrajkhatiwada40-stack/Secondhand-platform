import { Router } from 'express';
import * as reportController from '../controllers/report.controller.js';
import { authenticate } from '../middleware/auth.js';
import { authorize } from '../middleware/rbac.js';
import { validate } from '../middleware/validate.js';
import { paginationQuerySchema } from '../validators/common.js';
import { createReportSchema } from '../validators/report.validators.js';

const router = Router();
router.use(authenticate, authorize('USER', 'SALESPERSON'));

/**
 * @openapi
 * /reports:
 *   post:
 *     tags: [Reports]
 *     summary: Report a product, user or review
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [targetType, targetId, reason]
 *             properties:
 *               targetType: { type: string, enum: [PRODUCT, SALESPERSON, ORDER, USER] }
 *               targetId: { type: string }
 *               reason: { type: string, minLength: 3, maxLength: 1000 }
 *               description: { type: string, maxLength: 2000 }
 *     responses:
 *       201: { description: Report submitted }
 *       404: { description: Reported target not found }
 *       409: { description: Duplicate open report for the same target }
 */
router.post('/', validate({ body: createReportSchema.shape.body }), reportController.createReport);

/**
 * @openapi
 * /reports/mine:
 *   get:
 *     tags: [Reports]
 *     summary: List reports submitted by the authenticated user
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { $ref: '#/components/parameters/Page' }
 *       - { $ref: '#/components/parameters/Limit' }
 *     responses:
 *       200: { description: Paginated reports }
 */
router.get(
  '/mine',
  validate({ query: paginationQuerySchema }),
  reportController.listMyReports
);

export default router;
