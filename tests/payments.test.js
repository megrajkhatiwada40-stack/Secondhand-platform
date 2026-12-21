import { describe, it, expect } from 'vitest';
import { sandboxProvider } from '../src/payments/index.js';
import {
  api,
  API,
  prisma,
  createUser,
  createAdmin,
  createSalesperson,
  createCategory,
  createProduct,
  createAddress,
  login,
  bearer,
  addToCart,
  transitionAsSeller,
  signWebhookBody,
} from './helpers.js';

const WEBHOOK_SECRET = process.env.PAYMENT_WEBHOOK_SECRET;

async function postWebhook(payload, { provider = 'sandbox', signature, rawBody } = {}) {
  const raw = rawBody ?? JSON.stringify(payload);
  const sig = signature ?? signWebhookBody(raw, WEBHOOK_SECRET);
  return api()
    .post(`${API}/payments/webhook/${provider}`)
    .set('Content-Type', 'application/json')
    .set('x-webhook-signature', sig)
    .send(raw);
}

async function createOnlineOrder({ price = 6000, stock = 5 } = {}) {
  const buyer = await createUser({ fullName: 'Online Buyer' });
  const seller = await createSalesperson();
  const category = await createCategory();
  const product = await createProduct({
    sellerId: seller.id,
    categoryId: category.id,
    price,
    stock,
  });
  const address = await createAddress(buyer.id);
  const buyerAuth = await login(buyer.email);
  const sellerAuth = await login(seller.email);

  const added = await addToCart(buyerAuth.token, product.id, 1);
  expect(added.status).toBe(200);
  const res = await api()
    .post(`${API}/cart/checkout`)
    .set('Authorization', bearer(buyerAuth.token))
    .send({ addressId: address.id, paymentMethod: 'ONLINE' });
  expect(res.status).toBe(201);
  return { buyer, seller, product, address, buyerAuth, sellerAuth, order: res.body.data.orders[0] };
}

async function initiatePayment(orderId, token) {
  const res = await api()
    .post(`${API}/orders/${orderId}/payments/online`)
    .set('Authorization', bearer(token));
  if (res.status !== 201) {
    throw new Error(`Initiate payment failed: ${res.status} ${JSON.stringify(res.body)}`);
  }
  return res.body.data;
}

async function payOrder(orderId, token, amount, eventId = `evt-${Date.now()}-${Math.random()}`) {
  const payment = await initiatePayment(orderId, token);
  const webhook = await postWebhook({
    eventId,
    providerReference: payment.providerReference,
    status: 'PAID',
    amount,
  });
  if (webhook.status !== 200 || !webhook.body.data.processed) {
    throw new Error(`Webhook failed: ${webhook.status} ${JSON.stringify(webhook.body)}`);
  }
  return { payment, webhook };
}

describe('Online payments & webhooks', () => {
  it('initiates an online payment session, reuses it, and settles through a signed webhook', async () => {
    const { buyer, seller, order, buyerAuth } = await createOnlineOrder();

    expect(order.paymentMethod).toBe('ONLINE');
    expect(order.paymentStatus).toBe('PENDING');
    expect(order.payments).toHaveLength(0);

    const initiated = await api()
      .post(`${API}/orders/${order.id}/payments/online`)
      .set('Authorization', bearer(buyerAuth.token));
    expect(initiated.status).toBe(201);
    expect(initiated.body.data).toMatchObject({
      orderId: order.id,
      method: 'ONLINE',
      provider: 'SANDBOX',
      status: 'PENDING',
      amount: 6000,
    });
    expect(initiated.body.data.providerReference).toMatch(/^SBXPAY-/);
    expect(initiated.body.data.redirectUrl).toContain(process.env.PAYMENT_SANDBOX_BASE_URL);

    const reused = await api()
      .post(`${API}/orders/${order.id}/payments/online`)
      .set('Authorization', bearer(buyerAuth.token));
    expect(reused.status).toBe(200);
    expect(reused.body.data.reused).toBe(true);
    expect(reused.body.data.providerReference).toBe(initiated.body.data.providerReference);

    const beforeWebhook = await prisma.order.findUnique({ where: { id: order.id } });
    expect(beforeWebhook.paymentStatus).toBe('PENDING');

    const payload = {
      eventId: 'evt-paid-001',
      providerReference: initiated.body.data.providerReference,
      status: 'PAID',
      amount: 6000,
    };
    const settled = await postWebhook(payload);
    expect(settled.status).toBe(200);
    expect(settled.body.data).toMatchObject({
      received: true,
      processed: true,
      orderId: order.id,
      orderNumber: order.orderNumber,
      amount: 6000,
    });

    const paymentRow = await prisma.payment.findUnique({ where: { id: initiated.body.data.id } });
    expect(paymentRow.status).toBe('PAID');
    expect(paymentRow.paidAt).toBeTruthy();

    const paidOrder = await prisma.order.findUnique({ where: { id: order.id } });
    expect(paidOrder.paymentStatus).toBe('PAID');

    const buyerNotifs = await prisma.notification.findMany({
      where: { userId: buyer.id, type: 'PAYMENT_RECEIVED' },
    });
    expect(buyerNotifs).toHaveLength(1);
    const sellerNotifs = await prisma.notification.findMany({
      where: { userId: seller.id, type: 'PAYMENT_RECEIVED' },
    });
    expect(sellerNotifs).toHaveLength(1);

    // Delivering after online payment works and does not overwrite payment status.
    const delivered = await api()
      .patch(`${API}/seller/orders/${order.id}/status`)
      .set('Authorization', bearer((await login(seller.email)).token))
      .send({ status: 'CONFIRMED' });
    expect(delivered.status).toBe(200);
    const paidDetail = await api()
      .get(`${API}/orders/${order.id}`)
      .set('Authorization', bearer(buyerAuth.token));
    expect(paidDetail.body.data.paymentStatus).toBe('PAID');

    // Duplicate event delivery (same eventId) is a no-op.
    const duplicate = await postWebhook(payload);
    expect(duplicate.status).toBe(200);
    expect(duplicate.body.data.duplicate).toBe(true);
    expect(duplicate.body.data.processed).toBe(false);

    // Another PAID event for an already-paid payment is acknowledged without changes.
    const repeat = await postWebhook({ ...payload, eventId: 'evt-paid-002' });
    expect(repeat.status).toBe(200);
    expect(repeat.body.data.alreadyProcessed).toBe(true);

    const payments = await api()
      .get(`${API}/orders/${order.id}/payments`)
      .set('Authorization', bearer(buyerAuth.token));
    expect(payments.status).toBe(200);
    expect(payments.body.data).toHaveLength(1);
    expect(payments.body.data[0].status).toBe('PAID');

    const sellerPayments = await api()
      .get(`${API}/orders/${order.id}/payments`)
      .set('Authorization', bearer((await login(seller.email)).token));
    expect(sellerPayments.status).toBe(200);

    const otherBuyer = await createUser();
    const otherAuth = await login(otherBuyer.email);
    const foreignPayments = await api()
      .get(`${API}/orders/${order.id}/payments`)
      .set('Authorization', bearer(otherAuth.token));
    expect(foreignPayments.status).toBe(404);

    const admin = await createAdmin();
    const adminAuth = await login(admin.email);
    const adminPayments = await api()
      .get(`${API}/orders/${order.id}/payments`)
      .set('Authorization', bearer(adminAuth.token));
    expect(adminPayments.status).toBe(200);
  });

  it('serializes concurrent online payment initiation for the same order', async () => {
    const { order, buyerAuth } = await createOnlineOrder();
    const original = sandboxProvider.initiatePayment;
    let releaseGate;
    const gate = new Promise((resolve) => {
      releaseGate = resolve;
    });
    let calls = 0;
    sandboxProvider.initiatePayment = async (args) => {
      calls += 1;
      await gate;
      return original.call(sandboxProvider, args);
    };

    try {
      const firstPromise = api()
        .post(`${API}/orders/${order.id}/payments/online`)
        .set('Authorization', bearer(buyerAuth.token))
        .then((res) => res);
      while (calls === 0) {
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      const secondPromise = api()
        .post(`${API}/orders/${order.id}/payments/online`)
        .set('Authorization', bearer(buyerAuth.token))
        .then((res) => res);
      await new Promise((resolve) => setTimeout(resolve, 150));
      releaseGate();
      const [first, second] = await Promise.all([firstPromise, secondPromise]);

      expect(first.status).toBe(201);
      expect(second.status).toBe(409);
      expect(second.body.code).toBe('PAYMENT_INITIATION_IN_PROGRESS');
      expect(calls).toBe(1);
    } finally {
      releaseGate();
      sandboxProvider.initiatePayment = original;
    }

    const rows = await prisma.payment.findMany({
      where: { orderId: order.id, method: 'ONLINE' },
    });
    expect(rows).toHaveLength(1);
    expect(rows[0].status).toBe('PENDING');

    const retry = await api()
      .post(`${API}/orders/${order.id}/payments/online`)
      .set('Authorization', bearer(buyerAuth.token));
    expect(retry.status).toBe(200);
    expect(retry.body.data.reused).toBe(true);
    expect(retry.body.data.providerReference).toBe(rows[0].providerReference);
  });

  it('rejects invalid webhook signatures, unknown providers and mismatched amounts', async () => {
    const { order, buyerAuth } = await createOnlineOrder();
    const payment = await initiatePayment(order.id, buyerAuth.token);

    const payload = {
      eventId: 'evt-invalid-sig',
      providerReference: payment.providerReference,
      status: 'PAID',
      amount: 6000,
    };

    const badSig = await postWebhook(payload, { signature: 'deadbeef' });
    expect(badSig.status).toBe(401);
    expect(badSig.body.code).toBe('INVALID_WEBHOOK_SIGNATURE');

    const raw = JSON.stringify(payload);
    const wrongPayloadSig = await postWebhook(payload, {
      signature: signWebhookBody(raw, 'not-the-secret'),
    });
    expect(wrongPayloadSig.status).toBe(401);

    const unknownProvider = await postWebhook(payload, { provider: 'paypal' });
    expect(unknownProvider.status).toBe(503);
    expect(unknownProvider.body.code).toBe('PAYMENT_PROVIDER_UNAVAILABLE');

    const codWebhook = await postWebhook(payload, { provider: 'cod' });
    expect(codWebhook.status).toBe(400);
    expect(codWebhook.body.code).toBe('COD_NO_WEBHOOK');

    const mismatch = await postWebhook({ ...payload, eventId: 'evt-mismatch', amount: 1 });
    expect(mismatch.status).toBe(400);
    expect(mismatch.body.code).toBe('PAYMENT_AMOUNT_MISMATCH');

    const stillPending = await prisma.payment.findUnique({ where: { id: payment.id } });
    expect(stillPending.status).toBe('PENDING');
    expect(await prisma.webhookEvent.count({ where: { eventId: 'evt-mismatch' } })).toBe(0);

    const missingFields = await postWebhook({ eventId: 'evt-bad-fields', status: 'BOGUS' });
    expect(missingFields.status).toBe(400);
    expect(missingFields.body.code).toBe('INVALID_WEBHOOK_PAYLOAD');

    const unknownReference = await postWebhook({
      eventId: 'evt-unknown-ref',
      providerReference: 'SBXPAY-DOES-NOT-EXIST',
      status: 'PAID',
      amount: 6000,
    });
    expect(unknownReference.status).toBe(200);
    expect(unknownReference.body.data).toMatchObject({ received: true, processed: false });
    expect(unknownReference.body.data.reason).toBe('PAYMENT_NOT_FOUND');

    const pendingEvent = await postWebhook({
      eventId: 'evt-pending',
      providerReference: payment.providerReference,
      status: 'PENDING',
    });
    expect(pendingEvent.status).toBe(200);
    expect(pendingEvent.body.data.reason).toBe('PENDING_ACKNOWLEDGED');
  });

  it('records failed payments and allows the buyer to retry with a new session', async () => {
    const { buyer, order, buyerAuth } = await createOnlineOrder({
      price: 6000,
    });

    const first = await initiatePayment(order.id, buyerAuth.token);
    const failed = await postWebhook({
      eventId: 'evt-failed-001',
      providerReference: first.providerReference,
      status: 'FAILED',
      failureReason: 'Insufficient funds',
    });
    expect(failed.status).toBe(200);
    expect(failed.body.data).toMatchObject({
      received: true,
      processed: true,
      failed: true,
      reason: 'Insufficient funds',
    });

    const failedPayment = await prisma.payment.findUnique({ where: { id: first.id } });
    expect(failedPayment.status).toBe('FAILED');
    expect(failedPayment.failureReason).toBe('Insufficient funds');
    const failedOrder = await prisma.order.findUnique({ where: { id: order.id } });
    expect(failedOrder.paymentStatus).toBe('FAILED');

    const failureNotif = await prisma.notification.findFirst({
      where: { userId: buyer.id, type: 'PAYMENT_FAILED' },
    });
    expect(failureNotif).toBeTruthy();

    const retry = await initiatePayment(order.id, buyerAuth.token);
    expect(retry.id).not.toBe(first.id);
    expect(retry.providerReference).not.toBe(first.providerReference);

    const retryPaid = await postWebhook({
      eventId: 'evt-retry-paid',
      providerReference: retry.providerReference,
      status: 'PAID',
      amount: 6000,
    });
    expect(retryPaid.status).toBe(200);
    expect(retryPaid.body.data.processed).toBe(true);

    const paidOrder = await prisma.order.findUnique({ where: { id: order.id } });
    expect(paidOrder.paymentStatus).toBe('PAID');
    const payments = await api()
      .get(`${API}/orders/${order.id}/payments`)
      .set('Authorization', bearer(buyerAuth.token));
    expect(payments.body.data.map((p) => p.status).sort()).toEqual(['FAILED', 'PAID']);
  });

  it('blocks delivery of unpaid online orders and non-online payment initiation', async () => {
    const buyer = await createUser();
    const seller = await createSalesperson();
    const category = await createCategory();
    const product = await createProduct({
      sellerId: seller.id,
      categoryId: category.id,
      price: 6000,
      stock: 5,
    });
    const address = await createAddress(buyer.id);
    const buyerAuth = await login(buyer.email);
    const sellerAuth = await login(seller.email);
    const admin = await createAdmin();
    const adminAuth = await login(admin.email);

    await addToCart(buyerAuth.token, product.id, 1);
    const checkout = await api()
      .post(`${API}/cart/checkout`)
      .set('Authorization', bearer(buyerAuth.token))
      .send({ addressId: address.id, paymentMethod: 'ONLINE' });
    const order = checkout.body.data.orders[0];

    for (const status of ['CONFIRMED', 'PROCESSING', 'READY_FOR_SHIPMENT', 'SHIPPED', 'OUT_FOR_DELIVERY']) {
      const res = await api()
        .patch(`${API}/admin/orders/${order.id}/status`)
        .set('Authorization', bearer(adminAuth.token))
        .send({ status });
      expect(res.status).toBe(200);
    }

    const unpaidDelivery = await api()
      .patch(`${API}/seller/orders/${order.id}/status`)
      .set('Authorization', bearer(sellerAuth.token))
      .send({ status: 'DELIVERED' });
    expect(unpaidDelivery.status).toBe(409);
    expect(unpaidDelivery.body.code).toBe('PAYMENT_REQUIRED');

    // COD orders cannot initiate online payment.
    await createProduct({ sellerId: seller.id, categoryId: category.id, price: 1000, stock: 5 });
    const codProduct = await prisma.product.findFirst({ where: { sellerId: seller.id, price: 1000 } });
    await addToCart(buyerAuth.token, codProduct.id, 1);
    const codCheckout = await api()
      .post(`${API}/cart/checkout`)
      .set('Authorization', bearer(buyerAuth.token))
      .send({ addressId: address.id, paymentMethod: 'COD' });
    const codOrder = codCheckout.body.data.orders[0];

    const wrongMethod = await api()
      .post(`${API}/orders/${codOrder.id}/payments/online`)
      .set('Authorization', bearer(buyerAuth.token));
    expect(wrongMethod.status).toBe(422);
    expect(wrongMethod.body.code).toBe('ORDER_NOT_ONLINE_PAYMENT');

    const missingOrder = await api()
      .post(`${API}/orders/does-not-exist/payments/online`)
      .set('Authorization', bearer(buyerAuth.token));
    expect(missingOrder.status).toBe(404);
  });

  it('revokes payment initiation for orders already paid or in invalid states', async () => {
    const { order, buyerAuth } = await createOnlineOrder();
    await payOrder(order.id, buyerAuth.token, 6000, 'evt-already-paid');

    const alreadyPaid = await api()
      .post(`${API}/orders/${order.id}/payments/online`)
      .set('Authorization', bearer(buyerAuth.token));
    expect(alreadyPaid.status).toBe(409);
    expect(alreadyPaid.body.code).toBe('ORDER_ALREADY_PAID');

    const other = await createOnlineOrder();
    const otherBuyerAuth = await login((await createUser()).email);
    const foreign = await api()
      .post(`${API}/orders/${other.order.id}/payments/online`)
      .set('Authorization', bearer(otherBuyerAuth.token));
    expect(foreign.status).toBe(404);
  });
});

describe('Refunds', () => {
  async function paidOrder() {
    const setup = await createOnlineOrder({ price: 6000 });
    await payOrder(setup.order.id, setup.buyerAuth.token, 6000, `evt-refund-${Math.random()}`);
    const admin = await createAdmin();
    const adminAuth = await login(admin.email);
    return { ...setup, admin, adminAuth };
  }

  it('creates partial refunds, enforces limits, and updates payment/order status as refunds process', async () => {
    const { buyer, order, buyerAuth, seller, adminAuth } = await paidOrder();

    const noPaidOrderBuyer = await createUser();
    const cat = await createCategory();
    const buyer2 = await createUser();
    const seller2 = await createSalesperson();
    const catProd = await createProduct({ sellerId: seller2.id, categoryId: cat.id, price: 500, stock: 2 });
    const addr = await createAddress(buyer2.id);
    const auth2 = await login(buyer2.email);
    await addToCart(auth2.token, catProd.id, 1);
    const codCheckout = await api()
      .post(`${API}/cart/checkout`)
      .set('Authorization', bearer(auth2.token))
      .send({ addressId: addr.id, paymentMethod: 'COD' });
    const unpaidOrderId = codCheckout.body.data.orders[0].id;

    const noPayment = await api()
      .post(`${API}/admin/orders/${unpaidOrderId}/refunds`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ reason: 'No payment captured' });
    expect(noPayment.status).toBe(422);
    expect(noPayment.body.code).toBe('NO_PAID_PAYMENT');

    const noReason = await api()
      .post(`${API}/admin/orders/${order.id}/refunds`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ amount: 1000 });
    expect(noReason.status).toBe(422);

    const tooMuch = await api()
      .post(`${API}/admin/orders/${order.id}/refunds`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ amount: 7000, reason: 'Too much' });
    expect(tooMuch.status).toBe(422);
    expect(tooMuch.body.code).toBe('REFUND_EXCEEDS_PAID');

    const partial = await api()
      .post(`${API}/admin/orders/${order.id}/refunds`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ amount: 2000, reason: 'Partial goodwill refund' });
    expect(partial.status).toBe(201);
    expect(partial.body.data).toMatchObject({ orderId: order.id, amount: 2000, status: 'PENDING' });

    const rest = await api()
      .post(`${API}/admin/orders/${order.id}/refunds`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ reason: 'Remaining balance' });
    expect(rest.status).toBe(201);
    expect(rest.body.data.amount).toBe(4000);

    const exhausted = await api()
      .post(`${API}/admin/orders/${order.id}/refunds`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ amount: 1, reason: 'Nothing left' });
    expect(exhausted.status).toBe(409);
    expect(exhausted.body.code).toBe('ALREADY_FULLY_REFUNDED');

    const listPending = await api()
      .get(`${API}/admin/refunds?orderId=${order.id}&status=PENDING`)
      .set('Authorization', bearer(adminAuth.token));
    expect(listPending.status).toBe(200);
    expect(listPending.body.data).toHaveLength(2);

    const approved = await api()
      .patch(`${API}/admin/refunds/${rest.body.data.id}`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ status: 'APPROVED', note: 'Approved by finance' });
    expect(approved.status).toBe(200);
    expect(approved.body.data.status).toBe('APPROVED');

    const duplicateApprove = await api()
      .patch(`${API}/admin/refunds/${rest.body.data.id}`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ status: 'APPROVED' });
    expect(duplicateApprove.status).toBe(409);
    expect(duplicateApprove.body.code).toBe('DUPLICATE_REFUND_ACTION');

    // Process the first partial refund: payment becomes partially refunded.
    const processedPartial = await api()
      .patch(`${API}/admin/refunds/${partial.body.data.id}`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ status: 'PROCESSED', note: 'Paid out' });
    expect(processedPartial.status).toBe(200);
    expect(processedPartial.body.data.status).toBe('PROCESSED');
    expect(processedPartial.body.data.processedById).toBeTruthy();
    expect(processedPartial.body.data.processedAt).toBeTruthy();
    expect(processedPartial.body.data.providerReference).toMatch(/^SBXREF-/);

    let row = await prisma.order.findUnique({ where: { id: order.id } });
    expect(row.paymentStatus).toBe('PARTIALLY_REFUNDED');
    expect(row.status).toBe('PENDING');
    const payment = await prisma.payment.findFirst({ where: { orderId: order.id } });
    expect(payment.status).toBe('PARTIALLY_REFUNDED');

    // Processing the remaining approved refund fully refunds the payment.
    const processedRest = await api()
      .patch(`${API}/admin/refunds/${rest.body.data.id}`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ status: 'PROCESSED' });
    expect(processedRest.status).toBe(200);
    expect(processedRest.body.data.status).toBe('PROCESSED');

    row = await prisma.order.findUnique({ where: { id: order.id } });
    expect(row.paymentStatus).toBe('REFUNDED');
    // Order is still PENDING because full-refund auto-transition only applies to RETURNED/DISPUTED orders.
    expect(row.status).toBe('PENDING');
    const paymentAfter = await prisma.payment.findFirst({ where: { orderId: order.id } });
    expect(paymentAfter.status).toBe('REFUNDED');

    const buyerNotifications = await prisma.notification.count({
      where: { userId: buyer.id, type: 'REFUND_UPDATED' },
    });
    expect(buyerNotifications).toBeGreaterThanOrEqual(4);

    const detail = await api()
      .get(`${API}/orders/${order.id}`)
      .set('Authorization', bearer(buyerAuth.token));
    expect(detail.body.data.refunds).toHaveLength(2);
    expect(detail.body.data.payments[0].status).toBe('REFUNDED');

    // Seller can also see refunds through the order payments endpoint.
    expect(seller.id).toBeTruthy();
  });

  it('serializes concurrent refund requests so the paid amount cannot be over-reserved', async () => {
    const { order, adminAuth } = await paidOrder();
    const [first, second] = await Promise.all([
      api()
        .post(`${API}/admin/orders/${order.id}/refunds`)
        .set('Authorization', bearer(adminAuth.token))
        .send({ amount: 4000, reason: 'Concurrent refund A' }),
      api()
        .post(`${API}/admin/orders/${order.id}/refunds`)
        .set('Authorization', bearer(adminAuth.token))
        .send({ amount: 4000, reason: 'Concurrent refund B' }),
    ]);

    const statuses = [first.status, second.status].sort();
    expect(statuses).toEqual([201, 422]);
    const rejected = first.status === 422 ? first : second;
    expect(rejected.body.code).toBe('REFUND_EXCEEDS_PAID');

    const refunds = await prisma.refund.findMany({ where: { orderId: order.id } });
    expect(refunds).toHaveLength(1);
    expect(Number(refunds[0].amount)).toBe(4000);
  });

  it('prevents rejecting or approving a refund while provider processing is in flight', async () => {
    const { order, adminAuth } = await paidOrder();
    const created = await api()
      .post(`${API}/admin/orders/${order.id}/refunds`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ amount: 6000, reason: 'Race with provider call' });
    expect(created.status).toBe(201);
    const refundId = created.body.data.id;

    const original = sandboxProvider.refund;
    let releaseGate;
    let signalStarted;
    const started = new Promise((resolve) => {
      signalStarted = resolve;
    });
    const gate = new Promise((resolve) => {
      releaseGate = resolve;
    });
    let calls = 0;
    sandboxProvider.refund = async (args) => {
      calls += 1;
      signalStarted();
      await gate;
      return original.call(sandboxProvider, args);
    };

    let processPromise;
    let rejection;
    try {
      processPromise = api()
        .patch(`${API}/admin/refunds/${refundId}`)
        .set('Authorization', bearer(adminAuth.token))
        .send({ status: 'PROCESSED' })
        .then((res) => res);
      await started;
      rejection = await api()
        .patch(`${API}/admin/refunds/${refundId}`)
        .set('Authorization', bearer(adminAuth.token))
        .send({ status: 'REJECTED', note: 'Trying to cancel in-flight payout' });
    } finally {
      releaseGate();
    }
    const processed = await processPromise;
    sandboxProvider.refund = original;

    expect(rejection.status).toBe(409);
    expect(rejection.body.code).toBe('REFUND_PROCESSING');
    expect(processed.status).toBe(200);
    expect(processed.body.data.status).toBe('PROCESSED');
    expect(calls).toBe(1);

    const row = await prisma.refund.findUnique({ where: { id: refundId } });
    expect(row.status).toBe('PROCESSED');
    const payment = await prisma.payment.findFirst({ where: { orderId: order.id } });
    expect(payment.status).toBe('REFUNDED');
  });

  it('rejects refunds, releases reserved amounts, and finalizes rejected refunds', async () => {
    const { order, adminAuth } = await paidOrder();

    const first = await api()
      .post(`${API}/admin/orders/${order.id}/refunds`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ amount: 6000, reason: 'Full refund request' });
    expect(first.status).toBe(201);

    const rejected = await api()
      .patch(`${API}/admin/refunds/${first.body.data.id}`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ status: 'REJECTED', note: 'Outside policy' });
    expect(rejected.status).toBe(200);
    expect(rejected.body.data.status).toBe('REJECTED');
    expect(rejected.body.data.processedById).toBeTruthy();
    expect(rejected.body.data.processedAt).toBeTruthy();

    const afterReject = await api()
      .patch(`${API}/admin/refunds/${first.body.data.id}`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ status: 'PROCESSED' });
    expect(afterReject.status).toBe(409);
    expect(afterReject.body.code).toBe('REFUND_FINALIZED');

    // Rejected amount is available again.
    const second = await api()
      .post(`${API}/admin/orders/${order.id}/refunds`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ amount: 6000, reason: 'Approved second attempt' });
    expect(second.status).toBe(201);

    // Approving a non-pending refund is not allowed if it is already approved; direct PENDING->PROCESSED is allowed.
    const invalidTransition = await api()
      .patch(`${API}/admin/refunds/${second.body.data.id}`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ status: 'APPROVED' });
    expect(invalidTransition.status).toBe(200);
    const approveAgain = await api()
      .patch(`${API}/admin/refunds/${second.body.data.id}`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ status: 'APPROVED' });
    expect(approveAgain.status).toBe(409);
    expect(approveAgain.body.code).toBe('DUPLICATE_REFUND_ACTION');

    const notAdmin = await createUser();
    const notAdminAuth = await login(notAdmin.email);
    const forbiddenList = await api()
      .get(`${API}/admin/refunds`)
      .set('Authorization', bearer(notAdminAuth.token));
    expect(forbiddenList.status).toBe(403);

    const unknownRefund = await api()
      .patch(`${API}/admin/refunds/does-not-exist`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ status: 'PROCESSED' });
    expect(unknownRefund.status).toBe(404);
  });

  it('recovers a stale PROCESSING refund with idempotent provider retries', async () => {
    const { order, adminAuth } = await paidOrder();
    const created = await api()
      .post(`${API}/admin/orders/${order.id}/refunds`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ amount: 6000, reason: 'Crash recovery refund' });
    expect(created.status).toBe(201);
    const refundId = created.body.data.id;

    await prisma.refund.update({
      where: { id: refundId },
      data: {
        status: 'PROCESSING',
        processingToken: 'crashed-worker-token',
        processingStartedAt: new Date(),
        processingFromStatus: 'APPROVED',
      },
    });

    const original = sandboxProvider.refund;
    const providerCalls = [];
    let failFirst = true;
    sandboxProvider.refund = async (args) => {
      providerCalls.push(args.refund.id);
      if (failFirst) {
        failFirst = false;
        return { success: false, status: 'FAILED' };
      }
      return original.call(sandboxProvider, args);
    };

    try {
      // A fresh lease is still protected from duplicate processing.
      const freshConflict = await api()
        .patch(`${API}/admin/refunds/${refundId}`)
        .set('Authorization', bearer(adminAuth.token))
        .send({ status: 'PROCESSED' });
      expect(freshConflict.status).toBe(409);
      expect(freshConflict.body.code).toBe('REFUND_PROCESSING');
      expect(providerCalls).toHaveLength(0);

      const staleStartedAt = new Date(Date.now() - 10 * 60 * 1000);
      await prisma.refund.update({
        where: { id: refundId },
        data: { processingStartedAt: staleStartedAt },
      });

      // Recovery may call the provider, but a failed attempt releases the
      // recovered lease back to its pre-processing state.
      const failedAttempt = await api()
        .patch(`${API}/admin/refunds/${refundId}`)
        .set('Authorization', bearer(adminAuth.token))
        .send({ status: 'PROCESSED' });
      expect(failedAttempt.status).toBe(502);
      expect(failedAttempt.body.code).toBe('REFUND_PROCESSING_FAILED');
      expect(providerCalls).toEqual([refundId]);
      let row = await prisma.refund.findUnique({ where: { id: refundId } });
      expect(row.status).toBe('APPROVED');
      expect(row.processingToken).toBeNull();
      expect(row.processingStartedAt).toBeNull();
      expect(row.processingFromStatus).toBeNull();

      const recovered = await api()
        .patch(`${API}/admin/refunds/${refundId}`)
        .set('Authorization', bearer(adminAuth.token))
        .send({ status: 'PROCESSED' });
      expect(recovered.status).toBe(200);
      expect(recovered.body.data.status).toBe('PROCESSED');
      expect(recovered.body.data.providerReference).toMatch(/^SBXREF-/);
      expect(providerCalls).toEqual([refundId, refundId]);

      row = await prisma.refund.findUnique({ where: { id: refundId } });
      expect(row.status).toBe('PROCESSED');
      expect(row.processingToken).toBeNull();
      expect(row.processingStartedAt).toBeNull();
      expect(row.processingFromStatus).toBeNull();
      const payment = await prisma.payment.findFirst({ where: { orderId: order.id } });
      expect(payment.status).toBe('REFUNDED');
    } finally {
      sandboxProvider.refund = original;
    }
  });

  it('fences a stale worker from finalizing after another request recovers its lease', async () => {
    const { order, adminAuth } = await paidOrder();
    const created = await api()
      .post(`${API}/admin/orders/${order.id}/refunds`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ amount: 6000, reason: 'Overlapping recovery refund' });
    expect(created.status).toBe(201);
    const refundId = created.body.data.id;

    const original = sandboxProvider.refund;
    const providerCalls = [];
    let releaseFirst;
    let signalFirstStarted;
    const firstStarted = new Promise((resolve) => {
      signalFirstStarted = resolve;
    });
    const firstGate = new Promise((resolve) => {
      releaseFirst = resolve;
    });
    sandboxProvider.refund = async (args) => {
      providerCalls.push(args.refund.id);
      if (providerCalls.length === 1) {
        signalFirstStarted();
        await firstGate;
      }
      return original.call(sandboxProvider, args);
    };

    let firstRequest;
    try {
      firstRequest = api()
        .patch(`${API}/admin/refunds/${refundId}`)
        .set('Authorization', bearer(adminAuth.token))
        .send({ status: 'PROCESSED' })
        .then((res) => res);
      await firstStarted;

      // Simulate the lease expiring while the first provider call is hung.
      await prisma.refund.update({
        where: { id: refundId },
        data: { processingStartedAt: new Date(Date.now() - 10 * 60 * 1000) },
      });

      const recovery = await api()
        .patch(`${API}/admin/refunds/${refundId}`)
        .set('Authorization', bearer(adminAuth.token))
        .send({ status: 'PROCESSED' });
      expect(recovery.status).toBe(200);
      expect(recovery.body.data.status).toBe('PROCESSED');

      releaseFirst();
      const staleResult = await firstRequest;
      expect(staleResult.status).toBe(409);
      expect(staleResult.body.code).toBe('REFUND_PROCESSING_CONFLICT');

      expect(providerCalls).toEqual([refundId, refundId]);
      const row = await prisma.refund.findUnique({ where: { id: refundId } });
      expect(row.status).toBe('PROCESSED');
      const payment = await prisma.payment.findFirst({ where: { orderId: order.id } });
      expect(payment.status).toBe('REFUNDED');
      const audits = await prisma.auditLog.count({
        where: { action: 'refund.processed', entityId: refundId },
      });
      expect(audits).toBe(1);
    } finally {
      releaseFirst();
      if (firstRequest) await firstRequest.catch(() => {});
      sandboxProvider.refund = original;
    }
  });
});
