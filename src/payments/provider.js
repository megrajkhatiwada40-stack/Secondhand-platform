import crypto from 'node:crypto';

/**
 * Payment provider contract. Implementations must be stateless and must never
 * receive or store raw card data. A Nepal gateway (eSewa, Khalti, ...) should
 * implement this interface and be registered in `payments/index.js`.
 *
 * initiatePayment({ order, payment, settings })
 *   -> { providerReference, status: 'PENDING'|'PAID'|'FAILED', redirectUrl?, raw? }
 *
 * verifyWebhook({ rawBody, headers, body }) -> void (throw on bad signature)
 * parseWebhook({ rawBody, headers, body })
 *   -> { eventId, providerReference, status: 'PAID'|'FAILED'|'PENDING', amount?, failureReason?, raw? }
 *
 * refund({ refund, payment, order })
 *   -> { success: boolean, providerReference?, status: 'PROCESSED'|'PENDING'|'FAILED', raw? }
 */
export const PAYMENT_PROVIDER_CONTRACT = Object.freeze([
  'initiatePayment',
  'verifyWebhook',
  'parseWebhook',
  'refund',
]);

export function signWebhookPayload(rawBody, secret) {
  return crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
}

export function timingSafeCompare(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufferA = Buffer.from(a);
  const bufferB = Buffer.from(b);
  if (bufferA.length !== bufferB.length) return false;
  return crypto.timingSafeEqual(bufferA, bufferB);
}

export function parseWebhookJson(rawBody, body) {
  if (body && typeof body === 'object' && Object.keys(body).length > 0) return body;
  if (rawBody && rawBody.length > 0) {
    try {
      return JSON.parse(rawBody.toString('utf8'));
    } catch {
      return null;
    }
  }
  return null;
}

export default {
  PAYMENT_PROVIDER_CONTRACT,
  signWebhookPayload,
  timingSafeCompare,
  parseWebhookJson,
};
