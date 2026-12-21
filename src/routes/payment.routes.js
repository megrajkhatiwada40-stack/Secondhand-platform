import { Router } from 'express';
import * as paymentController from '../controllers/payment.controller.js';

const router = Router();

/**
 * @openapi
 * /payments/webhook/{provider}:
 *   post:
 *     tags: [Payments]
 *     summary: Receive payment status callbacks from a payment provider
 *     description: >
 *       Public endpoint. The raw JSON body must be signed with the provider webhook secret
 *       (for the sandbox provider, send `x-webhook-signature: <hex HMAC-SHA256 of raw body>`).
 *       Duplicate webhook events are ignored idempotently by event id.
 *     parameters:
 *       - name: provider
 *         in: path
 *         required: true
 *         schema: { type: string, enum: [cod, sandbox] }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             description: Provider-specific payload (sandbox uses eventId, paymentReference, status and amount)
 *     responses:
 *       200: { description: Webhook processed or ignored as duplicate }
 *       400: { description: Invalid signature or payload }
 *       404: { description: Payment or provider not found }
 */
router.post('/webhook/:provider', paymentController.paymentWebhook);

export default router;
