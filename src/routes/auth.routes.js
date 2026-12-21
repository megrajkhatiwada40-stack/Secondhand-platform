import { Router } from 'express';
import * as authController from '../controllers/auth.controller.js';
import { validate } from '../middleware/validate.js';
import { authenticate } from '../middleware/auth.js';
import { authLimiter } from '../middleware/rateLimit.js';
import {
  registerSchema,
  salespersonRegisterSchema,
  loginSchema,
  refreshSchema,
  updateProfileSchema,
  changePasswordSchema,
} from '../validators/auth.validators.js';

const router = Router();

/**
 * @openapi
 * /auth/register:
 *   post:
 *     tags: [Auth]
 *     summary: Register a customer (USER) account
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email, password, fullName]
 *             properties:
 *               email: { type: string, format: email }
 *               password: { type: string, minLength: 8, description: Must contain a letter and a number }
 *               fullName: { type: string }
 *               phone: { type: string }
 *     responses:
 *       201: { description: Account created }
 *       409: { description: Email already in use }
 *       422: { $ref: '#/components/responses/ValidationFailed' }
 */
router.post('/register', authLimiter, validate({ body: registerSchema.shape.body }), authController.register);

/**
 * @openapi
 * /auth/register/salesperson:
 *   post:
 *     tags: [Auth]
 *     summary: Register a SALESPERSON account with verification information (pending admin approval)
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email, password, fullName, phone, businessName, businessAddress, city, verificationDocuments]
 *             properties:
 *               email: { type: string, format: email }
 *               password: { type: string, minLength: 8 }
 *               fullName: { type: string }
 *               phone: { type: string }
 *               businessName: { type: string }
 *               businessAddress: { type: string }
 *               city: { type: string }
 *               description: { type: string }
 *               verificationDocuments:
 *                 type: array
 *                 minItems: 1
 *                 items: { type: string, format: uri }
 *     responses:
 *       201: { description: Salesperson account created with PENDING profile }
 *       409: { description: Email already in use }
 *       422: { $ref: '#/components/responses/ValidationFailed' }
 */
router.post(
  '/register/salesperson',
  authLimiter,
  validate({ body: salespersonRegisterSchema.shape.body }),
  authController.registerSalesperson
);

/**
 * @openapi
 * /auth/login:
 *   post:
 *     tags: [Auth]
 *     summary: Log in and receive access + refresh tokens
 *     description: Refresh token is returned in the body and set as an httpOnly cookie. Five failed attempts lock the account for 15 minutes.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email, password]
 *             properties:
 *               email: { type: string, format: email }
 *               password: { type: string }
 *     responses:
 *       200: { description: Logged in }
 *       401: { description: Invalid credentials }
 *       403: { description: Account suspended }
 *       423: { description: Account temporarily locked }
 *       429: { description: Rate limited }
 */
router.post('/login', authLimiter, validate({ body: loginSchema.shape.body }), authController.login);

/**
 * @openapi
 * /auth/refresh:
 *   post:
 *     tags: [Auth]
 *     summary: Rotate refresh token and obtain a new access token
 *     description: Refresh token may be sent in the body or the refreshToken cookie. Reuse of a revoked token revokes the entire token family.
 *     requestBody:
 *       required: false
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               refreshToken: { type: string }
 *     responses:
 *       200: { description: New token pair issued }
 *       401: { description: Missing, invalid, expired or reused refresh token }
 */
router.post('/refresh', authLimiter, validate({ body: refreshSchema.shape.body }), authController.refresh);

/**
 * @openapi
 * /auth/logout:
 *   post:
 *     tags: [Auth]
 *     summary: Log out of the current session (revokes refresh token and access tokens immediately)
 *     responses:
 *       200: { description: Logged out }
 */
router.post('/logout', validate({ body: refreshSchema.shape.body }), authController.logout);

/**
 * @openapi
 * /auth/logout-all:
 *   post:
 *     tags: [Auth]
 *     summary: Revoke all sessions and immediately invalidate access tokens for the current user
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: All sessions revoked }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 */
router.post('/logout-all', authenticate, authController.logoutAll);

/**
 * @openapi
 * /auth/me:
 *   get:
 *     tags: [Auth]
 *     summary: Get the authenticated user's profile
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Current user }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *   patch:
 *     tags: [Auth]
 *     summary: Update full name, phone or avatar
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               fullName: { type: string }
 *               phone: { type: string, nullable: true }
 *               avatarUrl: { type: string, format: uri, nullable: true }
 *     responses:
 *       200: { description: Profile updated }
 *       422: { $ref: '#/components/responses/ValidationFailed' }
 */
router.get('/me', authenticate, authController.me);
router.patch('/me', authenticate, validate({ body: updateProfileSchema.shape.body }), authController.updateMe);

/**
 * @openapi
 * /auth/me/password:
 *   patch:
 *     tags: [Auth]
 *     summary: Change password, revoke all sessions and immediately invalidate access tokens
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [currentPassword, newPassword]
 *             properties:
 *               currentPassword: { type: string }
 *               newPassword: { type: string, minLength: 8 }
 *     responses:
 *       200: { description: Password changed }
 *       400: { description: Current password incorrect or password reused }
 */
router.patch(
  '/me/password',
  authenticate,
  validate({ body: changePasswordSchema.shape.body }),
  authController.changePassword
);

export default router;
