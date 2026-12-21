import { Router } from 'express';
import * as userController from '../controllers/user.controller.js';
import { authenticate } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  createAddressSchema,
  updateAddressSchema,
  addressParamsSchema,
} from '../validators/user.validators.js';

const router = Router();
router.use(authenticate);

/**
 * @openapi
 * /users/me/addresses:
 *   get:
 *     tags: [Addresses]
 *     summary: List the authenticated user's delivery addresses
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Addresses }
 *   post:
 *     tags: [Addresses]
 *     summary: Create a delivery address (first address becomes default)
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/AddressInput' }
 *     responses:
 *       201: { description: Address created }
 *       422: { $ref: '#/components/responses/ValidationFailed' }
 */
router.get('/me/addresses', userController.listAddresses);
router.post(
  '/me/addresses',
  validate({ body: createAddressSchema.shape.body }),
  userController.createAddress
);

/**
 * @openapi
 * /users/me/addresses/{id}:
 *   patch:
 *     tags: [Addresses]
 *     summary: Update an owned delivery address
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ $ref: '#/components/parameters/PathId' }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/AddressInput' }
 *     responses:
 *       200: { description: Address updated }
 *       404: { $ref: '#/components/responses/NotFound' }
 *   delete:
 *     tags: [Addresses]
 *     summary: Delete an owned delivery address
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ $ref: '#/components/parameters/PathId' }]
 *     responses:
 *       200: { description: Address deleted }
 *       404: { $ref: '#/components/responses/NotFound' }
 */
router.patch(
  '/me/addresses/:id',
  validate({ params: addressParamsSchema.shape.params, body: updateAddressSchema.shape.body }),
  userController.updateAddress
);
router.delete(
  '/me/addresses/:id',
  validate({ params: addressParamsSchema.shape.params }),
  userController.deleteAddress
);

export default router;
