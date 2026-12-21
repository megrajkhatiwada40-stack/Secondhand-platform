import { Router } from 'express';
import * as uploadController from '../controllers/upload.controller.js';
import { authenticate, requireApprovedSalesperson } from '../middleware/auth.js';
import { authorize } from '../middleware/rbac.js';
import { productImageUpload } from '../middleware/upload.js';

const router = Router();
router.use(authenticate, authorize('SALESPERSON', 'ADMIN'), requireApprovedSalesperson);

/**
 * @openapi
 * /uploads/images:
 *   post:
 *     tags: [Uploads]
 *     summary: Upload product images to Cloudinary (approved salespeople and admins)
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             required: [images]
 *             properties:
 *               images:
 *                 type: array
 *                 maxItems: 8
 *                 items: { type: string, format: binary }
 *     responses:
 *       201: { description: Uploaded image metadata (url, publicId, width, height) }
 *       400: { description: Missing or invalid files }
 *       413: { description: File too large }
 *       503: { description: Cloudinary is not configured }
 */
router.post(
  '/images',
  productImageUpload.array('images', 8),
  uploadController.uploadProductImages
);

export default router;
