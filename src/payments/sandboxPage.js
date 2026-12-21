import crypto from 'node:crypto';
import { Router } from 'express';
import prisma from '../config/prisma.js';
import env from '../config/env.js';
import { signWebhookPayload } from './provider.js';
import { handlePaymentWebhook } from '../services/payment.service.js';

/**
 * Local hosted-checkout page for the sandbox payment provider.
 *
 * The sandbox provider redirects customers to `${PAYMENT_SANDBOX_BASE_URL}/checkout`.
 * This page simulates the gateway UI: the customer chooses success or failure,
 * and the server signs and processes a real provider webhook so the normal
 * signature-verified settlement path runs end to end. No real money moves.
 */

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getReturnBaseUrl() {
  if (env.PAYMENT_SANDBOX_RETURN_URL) {
    return env.PAYMENT_SANDBOX_RETURN_URL.replace(/\/+$/, '');
  }
  const preferred =
    env.corsOrigins.find((origin) => origin.endsWith(':5173')) || env.corsOrigins[0];
  return (preferred || 'http://localhost:5173').replace(/\/+$/, '');
}

function page({ title, body }) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(title)}</title>
<style>
  :root { color-scheme: light; }
  * { box-sizing: border-box; }
  body { margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 24px; font-family: system-ui, -apple-system, "Segoe UI", sans-serif; background: #f1f5f9; color: #0f172a; }
  main { width: 100%; max-width: 440px; background: #fff; border: 1px solid #e2e8f0; border-radius: 18px; padding: 28px; box-shadow: 0 20px 45px -24px rgba(5, 38, 31, .35); }
  .tag { display: inline-block; margin: 0 0 12px; padding: 4px 10px; border-radius: 999px; background: #fff8ed; color: #c54908; font-size: 11px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; }
  h1 { margin: 0 0 8px; font-size: 22px; }
  p { margin: 0 0 12px; color: #475569; font-size: 14px; line-height: 1.5; }
  dl { display: grid; grid-template-columns: auto 1fr; gap: 8px 16px; margin: 18px 0; font-size: 14px; }
  dt { color: #64748b; }
  dd { margin: 0; font-weight: 600; text-align: right; word-break: break-all; }
  .actions { display: grid; gap: 10px; margin-top: 20px; }
  button { width: 100%; padding: 12px 16px; border-radius: 12px; border: 0; font-size: 14px; font-weight: 700; cursor: pointer; }
  .pay { background: #106753; color: #fff; }
  .fail { background: #fff; color: #b91c1c; border: 1px solid #fecaca; }
  a { color: #106753; font-weight: 600; }
</style>
</head>
<body>
<main>${body}</main>
</body>
</html>`;
}

function sendPage(res, status, html) {
  return res.status(status).type('html').send(html);
}

function renderCheckout(payment) {
  const order = payment.order;
  const pending = payment.status === 'PENDING';
  const statusNote = pending
    ? 'Complete this simulated payment to let the marketplace confirm the result through a signed provider webhook.'
    : `This payment session is already ${escapeHtml(payment.status)}.`;

  return page({
    title: 'Sandbox payment gateway',
    body: `
<p class="tag">Sandbox gateway · no real money</p>
<h1>Complete your payment</h1>
<p>Order <strong>${escapeHtml(order?.orderNumber ?? '—')}</strong>. ${statusNote}</p>
<dl>
  <dt>Amount</dt><dd>NPR ${escapeHtml(Number(payment.amount).toLocaleString('en-US'))}</dd>
  <dt>Reference</dt><dd>${escapeHtml(payment.providerReference)}</dd>
</dl>
${
  pending
    ? `<form method="post" action="/pay/checkout/complete" class="actions">
  <input type="hidden" name="reference" value="${escapeHtml(payment.providerReference)}" />
  <button type="submit" name="action" value="success" class="pay">Pay now (simulate success)</button>
  <button type="submit" name="action" value="failure" class="fail">Fail payment (simulate failure)</button>
</form>`
    : `<div class="actions"><a href="/pay/checkout?reference=${encodeURIComponent(payment.providerReference)}">Refresh status</a></div>`
}
`,
  });
}

async function findSandboxPayment(reference) {
  if (!reference) return null;
  const payment = await prisma.payment.findUnique({
    where: { providerReference: reference },
    include: { order: { select: { id: true, orderNumber: true } } },
  });
  if (!payment || payment.provider !== 'SANDBOX') return null;
  return payment;
}

export function createSandboxPageRouter() {
  const router = Router();

  router.get('/checkout', async (req, res, next) => {
    try {
      const reference = typeof req.query.reference === 'string' ? req.query.reference.trim() : '';
      const payment = await findSandboxPayment(reference);
      if (!payment) {
        return sendPage(
          res,
          404,
          page({
            title: 'Payment session not found',
            body: '<h1>Payment session not found</h1><p>This sandbox payment link is invalid or has expired.</p>',
          })
        );
      }
      return sendPage(res, 200, renderCheckout(payment));
    } catch (error) {
      return next(error);
    }
  });

  router.post('/checkout/complete', async (req, res, next) => {
    try {
      const reference =
        typeof req.body?.reference === 'string' ? req.body.reference.trim() : '';
      const action = req.body?.action;
      const payment = await findSandboxPayment(reference);
      if (!payment) {
        return sendPage(
          res,
          404,
          page({
            title: 'Payment session not found',
            body: '<h1>Payment session not found</h1><p>This sandbox payment link is invalid or has expired.</p>',
          })
        );
      }
      if (!['success', 'failure'].includes(action)) {
        return sendPage(
          res,
          400,
          page({
            title: 'Invalid payment action',
            body: '<h1>Invalid payment action</h1><p>Choose success or failure to simulate the gateway result.</p>',
          })
        );
      }

      const returnUrl = new URL(
        `${getReturnBaseUrl()}/account/orders/${encodeURIComponent(payment.orderId)}`
      );

      if (payment.status === 'PENDING') {
        const payload = {
          eventId: `evt-sandbox-${crypto.randomUUID()}`,
          providerReference: payment.providerReference,
          status: action === 'failure' ? 'FAILED' : 'PAID',
          amount: Number(payment.amount),
          ...(action === 'failure'
            ? { failureReason: 'Payment declined in sandbox checkout' }
            : {}),
        };
        const rawBody = Buffer.from(JSON.stringify(payload));
        const signature = signWebhookPayload(rawBody, env.PAYMENT_WEBHOOK_SECRET);
        try {
          const outcome = await handlePaymentWebhook('sandbox', {
            rawBody,
            headers: { 'x-webhook-signature': signature },
            body: payload,
          });
          returnUrl.searchParams.set(
            'payment',
            outcome?.failed ? 'failed' : outcome?.processed ? 'success' : 'pending'
          );
        } catch {
          returnUrl.searchParams.set('payment', 'error');
        }
      } else {
        returnUrl.searchParams.set('payment', payment.status === 'PAID' ? 'success' : 'pending');
      }

      return res.redirect(303, returnUrl.toString());
    } catch (error) {
      return next(error);
    }
  });

  return router;
}

export default createSandboxPageRouter;
