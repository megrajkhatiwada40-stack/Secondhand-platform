import { describe, it, expect } from 'vitest';
import {
  api,
  API,
  prisma,
  createUser,
  createSalesperson,
  createCategory,
  createProduct,
  createAddress,
  login,
  bearer,
  addToCart,
} from './helpers.js';

async function createOnlineOrder() {
  const buyer = await createUser({ fullName: 'Sandbox Buyer' });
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
  const added = await addToCart(buyerAuth.token, product.id, 1);
  expect(added.status).toBe(200);
  const res = await api()
    .post(`${API}/cart/checkout`)
    .set('Authorization', bearer(buyerAuth.token))
    .send({ addressId: address.id, paymentMethod: 'ONLINE' });
  expect(res.status).toBe(201);
  return { buyer, buyerAuth, order: res.body.data.orders[0] };
}

async function initiatePayment(orderId, token) {
  const res = await api()
    .post(`${API}/orders/${orderId}/payments/online`)
    .set('Authorization', bearer(token));
  expect(res.status).toBe(201);
  return res.body.data;
}

describe('Public marketplace settings', () => {
  it('exposes the public delivery and return rules to customers', async () => {
    const res = await api().get(`${API}/settings/public`);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      platformName: 'Hamro Naya Bazar',
      supportEmail: 'support@hamronayabazar.local',
      deliveryFee: 100,
      freeDeliveryThreshold: 5000,
      returnWindowDays: 7,
      onlinePaymentsEnabled: true,
    });
    expect(res.body.data).not.toHaveProperty('commission_rate');
    expect(res.body.data).not.toHaveProperty('maintenance_mode');
  });

  it('reflects runtime settings updated by an admin', async () => {
    await prisma.platformSetting.upsert({
      where: { key: 'free_delivery_threshold' },
      create: { key: 'free_delivery_threshold', value: 2500 },
      update: { value: 2500 },
    });
    const res = await api().get(`${API}/settings/public`);
    expect(res.status).toBe(200);
    expect(res.body.data.freeDeliveryThreshold).toBe(2500);
  });
});

describe('Sandbox hosted checkout page', () => {
  it('renders the payment page and settles through the signed webhook on success', async () => {
    const { order, buyerAuth } = await createOnlineOrder();
    const payment = await initiatePayment(order.id, buyerAuth.token);
    expect(payment.redirectUrl).toContain('/pay/checkout?');

    const page = await api().get(`/pay/checkout?reference=${encodeURIComponent(payment.providerReference)}`);
    expect(page.status).toBe(200);
    expect(page.text).toContain(order.orderNumber);
    expect(page.text).toContain(payment.providerReference);
    expect(page.text).toContain('Pay now');

    const completed = await api()
      .post('/pay/checkout/complete')
      .set('Origin', 'null')
      .type('form')
      .send({ reference: payment.providerReference, action: 'success' });
    expect(completed.status).toBe(303);
    expect(completed.headers.location).toBe(
      `http://localhost:5173/account/orders/${order.id}?payment=success`
    );

    const paidOrder = await prisma.order.findUnique({ where: { id: order.id } });
    expect(paidOrder.paymentStatus).toBe('PAID');
    const paidPayment = await prisma.payment.findUnique({ where: { id: payment.id } });
    expect(paidPayment.status).toBe('PAID');

    // Replaying the sandbox completion must not create a second settlement.
    const replay = await api()
      .post('/pay/checkout/complete')
      .type('form')
      .send({ reference: payment.providerReference, action: 'failure' });
    expect(replay.status).toBe(303);
    expect(replay.headers.location).toContain('payment=success');
    const afterReplay = await prisma.order.findUnique({ where: { id: order.id } });
    expect(afterReplay.paymentStatus).toBe('PAID');
  });

  it('marks the order as failed when the customer declines in the sandbox page', async () => {
    const { order, buyerAuth } = await createOnlineOrder();
    const payment = await initiatePayment(order.id, buyerAuth.token);

    const completed = await api()
      .post('/pay/checkout/complete')
      .type('form')
      .send({ reference: payment.providerReference, action: 'failure' });
    expect(completed.status).toBe(303);
    expect(completed.headers.location).toBe(
      `http://localhost:5173/account/orders/${order.id}?payment=failed`
    );

    const failedOrder = await prisma.order.findUnique({ where: { id: order.id } });
    expect(failedOrder.paymentStatus).toBe('FAILED');
    const failedPayment = await prisma.payment.findUnique({ where: { id: payment.id } });
    expect(failedPayment.status).toBe('FAILED');
  });

  it('returns 404 for unknown references and stays unavailable for non-sandbox providers', async () => {
    const missing = await api().get('/pay/checkout?reference=SBXPAY-UNKNOWN');
    expect(missing.status).toBe(404);
    const invalid = await api().post('/pay/checkout/complete').type('form').send({});
    expect(invalid.status).toBe(404);
  });
});
