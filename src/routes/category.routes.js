import { Router } from 'express';
import * as categoryController from '../controllers/category.controller.js';
import { validate } from '../middleware/validate.js';
import {
  createCategorySchema,
  updateCategorySchema,
  categoryIdParamsSchema,
} from '../validators/category.validators.js';

// Mounted under /admin/categories after admin authentication.
const router = Router();

/**
 * @openapi
 * /admin/categories:
 *   get:
 *     tags: [Admin]
 *     summary: List all categories (including inactive)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Categories }
 *   post:
 *     tags: [Admin]
 *     summary: Create a category
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name]
 *             properties:
 *               name: { type: string }
 *               slug: { type: string }
 *               description: { type: string, nullable: true }
 *               imageUrl: { type: string, format: uri, nullable: true }
 *               parentId: { type: string, nullable: true }
 *               isActive: { type: boolean }
 *               sortOrder: { type: integer }
 *     responses:
 *       201: { description: Category created }
 *       409: { description: Category name or slug already exists }
 */
router.get('/', categoryController.adminListCategories);
router.post(
  '/',
  validate({ body: createCategorySchema.shape.body }),
  categoryController.createCategory
);

/**
 * @openapi
 * /admin/categories/{id}:
 *   patch:
 *     tags: [Admin]
 *     summary: Update a category
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ $ref: '#/components/parameters/PathId' }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               name: { type: string }
 *               slug: { type: string }
 *               description: { type: string, nullable: true }
 *               imageUrl: { type: string, format: uri, nullable: true }
 *               parentId: { type: string, nullable: true }
 *               isActive: { type: boolean }
 *               sortOrder: { type: integer }
 *     responses:
 *       200: { description: Category updated }
 *       404: { $ref: '#/components/responses/NotFound' }
 *   delete:
 *     tags: [Admin]
 *     summary: Delete an unused category
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ $ref: '#/components/parameters/PathId' }]
 *     responses:
 *       200: { description: Category deleted }
 *       409: { description: Category has products or child categories }
 */
router.patch(
  '/:id',
  validate({ params: updateCategorySchema.shape.params, body: updateCategorySchema.shape.body }),
  categoryController.updateCategory
);
router.delete(
  '/:id',
  validate({ params: categoryIdParamsSchema.shape.params }),
  categoryController.deleteCategory
);

export default router;
