import crypto from 'node:crypto';
import env from '../config/env.js';
import ApiError from '../utils/ApiError.js';
import { randomReference } from '../utils/slug.js';
import {
  parseWebhookJson,
  signWebhookPayload,
  timingSafeCompare,
} from './provider.js';

/**
 * Sandbox online gateway.
 *
 * It models the lifecycle of a hosted checkout: the API returns a redirect
 * URL, and a signed webhook later reports PAID / FAILED / PENDING. It is used
 * for development and tests, and documents the exact integration surface a
 * real Nepal gateway (eSewa, Khalti, ...) must implement.
 */
export const sandboxProvider = {
  name: 'SANDBOX',

  async initiatePayment({ order, payment }) {
    const providerReference = randomReference('SBXPAY');
    const redirectUrl = new URL(`${env.PAYMENT_SANDBOX_BASE_URL.replace(/\/$/, '')}/checkout`);
    redirectUrl.searchParams.set('reference', providerReference);
    redirectUrl.searchParams.set('order', order.orderNumber);
    redirectUrl.searchParams.set('amount', String(Number(order.total)));
    return {
      providerReference,
      status: 'PENDING',
      redirectUrl: redirectUrl.toString(),
      raw: { paymentId: payment.id, orderNumber: order.orderNumber },
    };
  },

  verifyWebhook({ rawBody, headers }) {
    const header = headers['x-webhook-signature'];
    const signature =
      typeof header === 'string'
        ? header.replace(/^sha256=/i, '').trim()
        : '';
    if (!rawBody || rawBody.length === 0) {
      throw ApiError.unauthorized('Missing webhook payload', {
        code: 'INVALID_WEBHOOK_SIGNATURE',
      });
    }
    const expected = signWebhookPayload(rawBody, env.PAYMENT_WEBHOOK_SECRET);
    if (!timingSafeCompare(signature, expected)) {
      throw ApiError.unauthorized('Invalid webhook signature', {
        code: 'INVALID_WEBHOOK_SIGNATURE',
      });
    }
  },

  parseWebhook({ rawBody, body }) {
    const payload = parseWebhookJson(rawBody, body);
    if (!payload || typeof payload !== 'object') {
      throw ApiError.badRequest('Invalid webhook payload', { code: 'INVALID_WEBHOOK_PAYLOAD' });
    }
    const { eventId, providerReference, status, amount, failureReason } = payload;
    if (!eventId || !providerReference || !['PAID', 'FAILED', 'PENDING'].includes(status)) {
      throw ApiError.badRequest('Webhook payload is missing required fields', {
        code: 'INVALID_WEBHOOK_PAYLOAD',
      });
    }
    if (amount !== undefined && (typeof amount !== 'number' || !Number.isFinite(amount))) {
      throw ApiError.badRequest('Webhook amount must be a number', {
        code: 'INVALID_WEBHOOK_PAYLOAD',
      });
    }
    return {
      eventId: String(eventId),
      providerReference: String(providerReference),
      status,
      amount,
      failureReason: failureReason ? String(failureReason) : undefined,
      raw: payload,
    };
  },

  async refund({ refund }) {
    const referenceSuffix = crypto
      .createHash('sha256')
      .update(String(refund.id))
      .digest('hex')
      .slice(0, 20)
      .toUpperCase();
    return {
      success: true,
      status: 'PROCESSED',
      // Deterministic per refund so retries are idempotent.
      providerReference: `SBXREF-${referenceSuffix}`,
      raw: { refundId: refund.id, amount: Number(refund.amount) },
    };
  },
};

export default sandboxProvider;
