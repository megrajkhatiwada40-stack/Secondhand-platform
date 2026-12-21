import crypto from 'node:crypto';
import { describe, it, expect } from 'vitest';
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
  placeCodOrder,
  transitionAsSeller,
  deliverAsSeller,
  uid,
} from './helpers.js';

async function makeSellerProduct(overrides = {}) {
  const seller = await createSalesperson();
  const category = await createCategory();
  const product = await createProduct({
    sellerId: seller.id,
    categoryId: category.id,
    ...overrides,
  });
  return { seller, category, product };
}

describe('Checkout', () => {
  it('splits a multi-seller cart into orders, reserves stock, and clears the cart', async () => {
    const buyer = await createUser({ fullName: 'Buyer One' });
    const sellerA = await createSalesperson();
    const sellerB = await createSalesperson({ commissionRate: 0.05 });
    const category = await createCategory();
    const productA = await createProduct({
      sellerId: sellerA.id,
      categoryId: category.id,
      title: 'Seller A Item',
      price: 1000,
      stock: 2,
    });
    const productB = await createProduct({
      sellerId: sellerB.id,
      categoryId: category.id,
      title: 'Seller B Item',
      price: 6000,
      stock: 1,
    });

    const buyerAuth = await login(buyer.email);
    const address = await createAddress(buyer.id, {
      fullName: 'Buyer One',
      line1: 'Baneshwor Height',
      city: 'Kathmandu',
    });

    expect((await addToCart(buyerAuth.token, productA.id, 2)).status).toBe(200);
    expect((await addToCart(buyerAuth.token, productB.id, 1)).status).toBe(200);

    const res = await api()
      .post(`${API}/cart/checkout`)
      .set('Authorization', bearer(buyerAuth.token))
      .send({ addressId: address.id, paymentMethod: 'COD', notes: 'Call before delivery' });
    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.checkoutGroupId).toBeTruthy();
    expect(res.body.data.orders).toHaveLength(2);
    expect(res.body.data.summary).toMatchObject({
      orderCount: 2,
      subtotal: 8000,
      deliveryFee: 100,
      discount: 0,
      total: 8100,
      paymentMethod: 'COD',
    });

    const orderA = res.body.data.orders.find((o) => o.sellerId === sellerA.id);
    const orderB = res.body.data.orders.find((o) => o.sellerId === sellerB.id);

    expect(orderA).toMatchObject({
      buyerId: buyer.id,
      status: 'PENDING',
      paymentMethod: 'COD',
      paymentStatus: 'PENDING',
      subtotal: 2000,
      deliveryFee: 100,
      total: 2100,
      commissionRate: 0.1,
      commissionAmount: 200,
      sellerEarning: 1800,
      notes: 'Call before delivery',
    });
    expect(orderA.orderNumber).toMatch(/^HNB-/);
    expect(orderA.shipping).toMatchObject({
      fullName: 'Buyer One',
      line1: 'Baneshwor Height',
      city: 'Kathmandu',
      country: 'Nepal',
    });
    expect(orderA.items).toHaveLength(1);
    expect(orderA.items[0]).toMatchObject({
      productId: productA.id,
      titleSnapshot: 'Seller A Item',
      priceSnapshot: 1000,
      quantity: 2,
      subtotal: 2000,
    });
    expect(orderA.payments).toHaveLength(1);
    expect(orderA.payments[0]).toMatchObject({
      method: 'COD',
      provider: 'COD',
      status: 'PENDING',
      amount: 2100,
    });
    expect(orderA.statusHistory[0]).toMatchObject({ fromStatus: null, toStatus: 'PENDING' });

    expect(orderB).toMatchObject({
      subtotal: 6000,
      deliveryFee: 0,
      total: 6000,
      commissionRate: 0.05,
      commissionAmount: 300,
      sellerEarning: 5700,
    });

    const stockA = await prisma.product.findUnique({ where: { id: productA.id } });
    expect(stockA.stock).toBe(0);
    expect(stockA.status).toBe('SOLD');
    expect(stockA.availability).toBe(false);
    expect(stockA.soldCount).toBe(2);
    const stockB = await prisma.product.findUnique({ where: { id: productB.id } });
    expect(stockB.stock).toBe(0);
    expect(stockB.status).toBe('SOLD');

    const cart = await api().get(`${API}/cart`).set('Authorization', bearer(buyerAuth.token));
    expect(cart.body.data.items).toHaveLength(0);

    const buyerOrder = await prisma.order.findUnique({
      where: { id: orderA.id },
      include: { statusHistory: true },
    });
    expect(buyerOrder.statusHistory).toHaveLength(1);

    const buyerNotifications = await prisma.notification.count({
      where: { userId: buyer.id, type: 'ORDER_CREATED' },
    });
    expect(buyerNotifications).toBe(2);
    const sellerNotifications = await prisma.notification.count({
      where: { sellerId: undefined, userId: sellerA.id, type: 'ORDER_CREATED' },
    });
    expect(sellerNotifications).toBe(1);

    const myOrders = await api().get(`${API}/orders`).set('Authorization', bearer(buyerAuth.token));
    expect(myOrders.status).toBe(200);
    expect(myOrders.body.data).toHaveLength(2);

    const sellerOrders = await api()
      .get(`${API}/seller/orders`)
      .set('Authorization', bearer((await login(sellerA.email)).token));
    expect(sellerOrders.status).toBe(200);
    expect(sellerOrders.body.data).toHaveLength(1);
    expect(sellerOrders.body.data[0].id).toBe(orderA.id);
  });

  it('rejects empty carts, foreign addresses, invalid payloads and unavailable items', async () => {
    const buyer = await createUser();
    const other = await createUser();
    const seller = await createSalesperson();
    const category = await createCategory();
    const product = await createProduct({ sellerId: seller.id, categoryId: category.id, stock: 3 });
    const auth = await login(buyer.email);
    const address = await createAddress(buyer.id);
    const foreignAddress = await createAddress(other.id);

    const empty = await api()
      .post(`${API}/cart/checkout`)
      .set('Authorization', bearer(auth.token))
      .send({ addressId: address.id, paymentMethod: 'COD' });
    expect(empty.status).toBe(422);
    expect(empty.body.code).toBe('CART_EMPTY');

    await addToCart(auth.token, product.id, 1);

    const foreign = await api()
      .post(`${API}/cart/checkout`)
      .set('Authorization', bearer(auth.token))
      .send({ addressId: foreignAddress.id, paymentMethod: 'COD' });
    expect(foreign.status).toBe(404);
    expect(foreign.body.code).toBe('ADDRESS_NOT_FOUND');

    const invalidMethod = await api()
      .post(`${API}/cart/checkout`)
      .set('Authorization', bearer(auth.token))
      .send({ addressId: address.id, paymentMethod: 'CRYPTO' });
    expect(invalidMethod.status).toBe(422);

    const tooShortKey = await api()
      .post(`${API}/cart/checkout`)
      .set('Authorization', bearer(auth.token))
      .send({ addressId: address.id, paymentMethod: 'COD', idempotencyKey: 'short' });
    expect(tooShortKey.status).toBe(422);

    // Item becomes unavailable after it was added to the cart.
    await prisma.product.update({ where: { id: product.id }, data: { availability: false } });
    const unavailable = await api()
      .post(`${API}/cart/checkout`)
      .set('Authorization', bearer(auth.token))
      .send({ addressId: address.id, paymentMethod: 'COD' });
    expect(unavailable.status).toBe(422);
    expect(unavailable.body.code).toBe('PRODUCT_UNAVAILABLE');

    const untouched = await prisma.product.findUnique({ where: { id: product.id } });
    expect(untouched.stock).toBe(3);
    const stillInCart = await prisma.cartItem.count({ where: { productId: product.id } });
    expect(stillInCart).toBe(1);
  });

  it('handles idempotency keys: replay, conflict, failure reset, and header support', async () => {
    const buyer = await createUser();
    const seller = await createSalesperson();
    const category = await createCategory();
    const product = await createProduct({ sellerId: seller.id, categoryId: category.id, stock: 5 });
    const address = await createAddress(buyer.id);
    const auth = await login(buyer.email);

    // A failed checkout releases the key for retry.
    await addToCart(auth.token, product.id, 2);
    const failed = await api()
      .post(`${API}/cart/checkout`)
      .set('Authorization', bearer(auth.token))
      .send({ addressId: 'missing-address', paymentMethod: 'COD', idempotencyKey: 'retry-key-123' });
    expect(failed.status).toBe(404);
    const keysAfterFailure = await prisma.idempotencyKey.count({ where: { userId: buyer.id } });
    expect(keysAfterFailure).toBe(0);

    const first = await api()
      .post(`${API}/cart/checkout`)
      .set('Authorization', bearer(auth.token))
      .send({ addressId: address.id, paymentMethod: 'COD', idempotencyKey: 'retry-key-123' });
    expect(first.status).toBe(201);
    const firstOrderIds = first.body.data.orders.map((o) => o.id);
    const storedKey = await prisma.idempotencyKey.findFirst({ where: { userId: buyer.id } });
    expect(storedKey.completedAt).toBeTruthy();
    expect(storedKey.statusCode).toBe(201);

    const replay = await api()
      .post(`${API}/cart/checkout`)
      .set('Authorization', bearer(auth.token))
      .send({ addressId: address.id, paymentMethod: 'COD', idempotencyKey: 'retry-key-123' });
    expect(replay.status).toBe(200);
    expect(replay.body.data.orders.map((o) => o.id)).toEqual(firstOrderIds);
    expect(await prisma.order.count({ where: { buyerId: buyer.id } })).toBe(1);

    const conflict = await api()
      .post(`${API}/cart/checkout`)
      .set('Authorization', bearer(auth.token))
      .send({ addressId: address.id, paymentMethod: 'COD', notes: 'Different', idempotencyKey: 'retry-key-123' });
    expect(conflict.status).toBe(409);
    expect(conflict.body.code).toBe('IDEMPOTENCY_KEY_REUSED');

    await addToCart(auth.token, product.id, 1);
    const headerKey = `header-${uid()}-key`;
    const viaHeader = await api()
      .post(`${API}/cart/checkout`)
      .set('Authorization', bearer(auth.token))
      .set('Idempotency-Key', headerKey)
      .send({ addressId: address.id, paymentMethod: 'COD' });
    expect(viaHeader.status).toBe(201);

    const headerReplay = await api()
      .post(`${API}/cart/checkout`)
      .set('Authorization', bearer(auth.token))
      .set('Idempotency-Key', headerKey)
      .send({ addressId: address.id, paymentMethod: 'COD' });
    expect(headerReplay.status).toBe(200);
    expect(headerReplay.body.data.orders[0].id).toBe(viaHeader.body.data.orders[0].id);

    // A key left incomplete by a crashed worker is reclaimed after a short timeout.
    const staleKey = `stale-${uid()}-key`;
    const staleHash = crypto
      .createHash('sha256')
      .update(JSON.stringify({ addressId: address.id, paymentMethod: 'COD', notes: null }))
      .digest('hex');
    await prisma.idempotencyKey.create({
      data: {
        userId: buyer.id,
        scope: 'checkout',
        key: staleKey,
        requestHash: staleHash,
        createdAt: new Date(Date.now() - 5 * 60 * 1000),
      },
    });
    await addToCart(auth.token, product.id, 1);
    const recovered = await api()
      .post(`${API}/cart/checkout`)
      .set('Authorization', bearer(auth.token))
      .send({ addressId: address.id, paymentMethod: 'COD', idempotencyKey: staleKey });
    expect(recovered.status).toBe(201);
    const recoveredKey = await prisma.idempotencyKey.findUnique({
      where: { userId_scope_key: { userId: buyer.id, scope: 'checkout', key: staleKey } },
    });
    expect(recoveredKey.completedAt).toBeTruthy();
  });

  it('never oversells the last unit under concurrent checkouts', async () => {
    const seller = await createSalesperson();
    const category = await createCategory();
    const product = await createProduct({
      sellerId: seller.id,
      categoryId: category.id,
      stock: 1,
      price: 1500,
    });

    const buyers = await Promise.all([createUser(), createUser()]);
    const auths = await Promise.all(buyers.map((b) => login(b.email)));
    const addresses = await Promise.all(buyers.map((b) => createAddress(b.id)));
    await Promise.all(auths.map((auth) => addToCart(auth.token, product.id, 1)));

    const responses = await Promise.all(
      auths.map((auth, index) =>
        api()
          .post(`${API}/cart/checkout`)
          .set('Authorization', bearer(auth.token))
          .send({ addressId: addresses[index].id, paymentMethod: 'COD' })
      )
    );

    const statuses = responses.map((r) => r.status).sort();
    expect(statuses).toEqual([201, 422]);
    const failure = responses.find((r) => r.status === 422);
    expect(['PRODUCT_UNAVAILABLE', 'INSUFFICIENT_STOCK', 'OUT_OF_STOCK']).toContain(failure.body.code);

    const orders = await prisma.order.findMany({ where: { items: { some: { productId: product.id } } } });
    expect(orders).toHaveLength(1);
    const finalProduct = await prisma.product.findUnique({ where: { id: product.id } });
    expect(finalProduct.stock).toBe(0);
    expect(finalProduct.status).toBe('SOLD');
  });
});

describe('Orders', () => {
  async function setupDeliveredCodOrder(productOverrides = {}) {
    const buyer = await createUser();
    const { seller, product } = await makeSellerProduct({ stock: 3, price: 2000, ...productOverrides });
    const address = await createAddress(buyer.id);
    const buyerAuth = await login(buyer.email);
    const sellerAuth = await login(seller.email);
    const order = await placeCodOrder({
      buyerToken: buyerAuth.token,
      addressId: address.id,
      productId: product.id,
      quantity: 1,
    });
    return { buyer, seller, product, address, buyerAuth, sellerAuth, order };
  }

  it('moves a COD order through the fulfillment lifecycle and marks payment paid on delivery', async () => {
    const { buyer, seller, product, buyerAuth, sellerAuth, order } = await setupDeliveredCodOrder();

    const detail = await api()
      .get(`${API}/orders/${order.id}`)
      .set('Authorization', bearer(buyerAuth.token));
    expect(detail.status).toBe(200);
    expect(detail.body.data.status).toBe('PENDING');
    expect(detail.body.data.paymentStatus).toBe('PENDING');

    const skip = await api()
      .patch(`${API}/seller/orders/${order.id}/status`)
      .set('Authorization', bearer(sellerAuth.token))
      .send({ status: 'SHIPPED' });
    expect(skip.status).toBe(409);
    expect(skip.body.code).toBe('INVALID_ORDER_TRANSITION');

    const forbiddenSeller = await api()
      .patch(`${API}/seller/orders/${order.id}/status`)
      .set('Authorization', bearer(sellerAuth.token))
      .send({ status: 'DISPUTED' });
    expect(forbiddenSeller.status).toBe(403);
    expect(forbiddenSeller.body.code).toBe('SELLER_TRANSITION_FORBIDDEN');

    const delivered = await deliverAsSeller(sellerAuth.token, order.id);
    expect(delivered.status).toBe('DELIVERED');
    expect(delivered.paymentStatus).toBe('PAID');
    expect(delivered.deliveredAt).toBeTruthy();
    expect(delivered.completedAt).toBeTruthy();

    const finalDetail = await api()
      .get(`${API}/orders/${order.id}`)
      .set('Authorization', bearer(buyerAuth.token));
    expect(finalDetail.body.data.status).toBe('DELIVERED');
    expect(finalDetail.body.data.paymentStatus).toBe('PAID');
    expect(finalDetail.body.data.statusHistory).toHaveLength(7);
    expect(finalDetail.body.data.payments[0].status).toBe('PAID');
    expect(finalDetail.body.data.payments[0].paidAt).toBeTruthy();

    const notifications = await prisma.notification.count({
      where: { userId: buyer.id, type: 'ORDER_STATUS_CHANGED' },
    });
    expect(notifications).toBe(6);

    const dashboard = await api()
      .get(`${API}/seller/dashboard`)
      .set('Authorization', bearer(sellerAuth.token));
    expect(dashboard.status).toBe(200);
    expect(dashboard.body.data.orders.delivered).toBe(1);
    expect(dashboard.body.data.earnings.deliveredSales).toBe(2000);
    expect(dashboard.body.data.earnings.netEarnings).toBe(1800);

    const earnings = await api()
      .get(`${API}/seller/earnings`)
      .set('Authorization', bearer(sellerAuth.token));
    expect(earnings.status).toBe(200);
    expect(earnings.body.data.summary).toMatchObject({
      deliveredOrders: 1,
      deliveredSales: 2000,
      commissions: 200,
      netEarnings: 1800,
    });
    expect(earnings.body.data.transactions[0].orderId).toBe(order.id);

    // Seller stats reflect delivered / sold items.
    const stats = await api()
      .get(`${API}/seller/products/${product.id}/stats`)
      .set('Authorization', bearer(sellerAuth.token));
    expect(stats.body.data).toMatchObject({ deliveredOrders: 1, deliveredUnits: 1, grossSales: 2000 });
  });

  it('lets a buyer cancel an unpaid order before shipment and restocks inventory', async () => {
    const { buyer, seller, product, buyerAuth, sellerAuth, order } = await setupDeliveredCodOrder({
      stock: 1,
    });
    const soldProduct = await prisma.product.findUnique({ where: { id: product.id } });
    expect(soldProduct.status).toBe('SOLD');
    expect(soldProduct.stock).toBe(0);

    const badReason = await api()
      .post(`${API}/orders/${order.id}/cancel`)
      .set('Authorization', bearer(buyerAuth.token));
    expect(badReason.status).toBe(200);
    expect(badReason.body.data.status).toBe('CANCELLED');

    const restocked = await prisma.product.findUnique({ where: { id: product.id } });
    expect(restocked.stock).toBe(1);
    expect(restocked.status).toBe('APPROVED');
    expect(restocked.availability).toBe(true);
    expect(restocked.soldCount).toBe(0);
    expect(restocked.soldCount).toBe(0);

    const afterCancel = await api()
      .get(`${API}/orders/${order.id}`)
      .set('Authorization', bearer(buyerAuth.token));
    expect(afterCancel.body.data.cancelReason).toBe('Cancelled by buyer');
    expect(afterCancel.body.data.refunds).toHaveLength(0);
    expect(afterCancel.body.data.paymentStatus).toBe('PENDING');

    const cancelAgain = await api()
      .post(`${API}/orders/${order.id}/cancel`)
      .set('Authorization', bearer(buyerAuth.token));
    expect(cancelAgain.status).toBe(409);
    expect(cancelAgain.body.code).toBe('ORDER_NOT_CANCELLABLE');

    const sellerCancelAnother = await sellerCancelPending(buyerAuth, sellerAuth, seller, product);
    expect(sellerCancelAnother).toBeTruthy();

    const cancelNotify = await prisma.notification.findFirst({
      where: { userId: buyer.id, type: 'ORDER_CANCELLED' },
    });
    expect(cancelNotify).toBeTruthy();
  });

  async function sellerCancelPending(buyerAuth, sellerAuth, seller, product) {
    const buyer = await prisma.user.findUnique({ where: { id: buyerAuth.user.id } });
    const address = await prisma.address.findFirst({ where: { userId: buyer.id } });
    await prisma.product.update({ where: { id: product.id }, data: { stock: 2, status: 'APPROVED', availability: true } });
    const order = await placeCodOrder({
      buyerToken: buyerAuth.token,
      addressId: address.id,
      productId: product.id,
      quantity: 1,
    });
    const res = await api()
      .patch(`${API}/seller/orders/${order.id}/status`)
      .set('Authorization', bearer(sellerAuth.token))
      .send({ status: 'CANCELLED', note: 'Item damaged' });
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('CANCELLED');
    expect(res.body.data.cancelReason).toBe('Item damaged');
    expect(res.body.data.cancelledById).toBe(seller.id);
    return true;
  }

  it('allows buyer confirmation of delivery only from shipped states', async () => {
    const { buyerAuth, sellerAuth, order } = await setupDeliveredCodOrder();

    const early = await api()
      .post(`${API}/orders/${order.id}/confirm-delivery`)
      .set('Authorization', bearer(buyerAuth.token));
    expect(early.status).toBe(409);
    expect(early.body.code).toBe('ORDER_NOT_CONFIRMABLE');

    for (const status of ['CONFIRMED', 'PROCESSING', 'READY_FOR_SHIPMENT', 'SHIPPED']) {
      await transitionAsSeller(sellerAuth.token, order.id, status);
    }
    // Buyer cannot cancel after shipment.
    const lateCancel = await api()
      .post(`${API}/orders/${order.id}/cancel`)
      .set('Authorization', bearer(buyerAuth.token));
    expect(lateCancel.status).toBe(409);
    expect(lateCancel.body.code).toBe('ORDER_NOT_CANCELLABLE');

    const confirmed = await api()
      .post(`${API}/orders/${order.id}/confirm-delivery`)
      .set('Authorization', bearer(buyerAuth.token));
    expect(confirmed.status).toBe(200);
    expect(confirmed.body.data.status).toBe('DELIVERED');
    expect(confirmed.body.data.paymentStatus).toBe('PAID');
  });

  it('supports return requests, seller return decisions, restocking and automatic refunds', async () => {
    const { buyerAuth, sellerAuth, product, order } = await setupDeliveredCodOrder({
      stock: 2,
      price: 4000,
    });
    await deliverAsSeller(sellerAuth.token, order.id);

    const badReason = await api()
      .post(`${API}/orders/${order.id}/return`)
      .set('Authorization', bearer(buyerAuth.token))
      .send({ reason: 'bad' });
    expect(badReason.status).toBe(422);

    const requested = await api()
      .post(`${API}/orders/${order.id}/return`)
      .set('Authorization', bearer(buyerAuth.token))
      .send({ reason: 'Item has a hidden crack on the back' });
    expect(requested.status).toBe(200);
    expect(requested.body.data.status).toBe('RETURN_REQUESTED');
    expect(requested.body.data.returnReason).toBe('Item has a hidden crack on the back');
    expect(requested.body.data.returnRequestedAt).toBeTruthy();

    const requestAgain = await api()
      .post(`${API}/orders/${order.id}/return`)
      .set('Authorization', bearer(buyerAuth.token))
      .send({ reason: 'Trying again to request a return' });
    expect(requestAgain.status).toBe(409);
    expect(requestAgain.body.code).toBe('ORDER_NOT_RETURNABLE');

    // Seller can accept the return from RETURN_REQUESTED.
    const returned = await transitionAsSeller(sellerAuth.token, order.id, 'RETURNED');
    expect(returned.status).toBe('RETURNED');

    const restocked = await prisma.product.findUnique({ where: { id: product.id } });
    // 1 remaining after sale + 1 returned
    expect(restocked.stock).toBe(2);

    const detail = await api()
      .get(`${API}/orders/${order.id}`)
      .set('Authorization', bearer(buyerAuth.token));
    expect(detail.body.data.refunds).toHaveLength(1);
    expect(detail.body.data.refunds[0]).toMatchObject({
      status: 'PENDING',
      amount: 4100,
      reason: 'Item returned and refund requested',
    });

    const admin = await createAdmin();
    const adminAuth = await login(admin.email);
    const refundId = detail.body.data.refunds[0].id;

    const processed = await api()
      .patch(`${API}/admin/refunds/${refundId}`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ status: 'PROCESSED', note: 'Refunded to bank' });
    expect(processed.status).toBe(200);
    expect(processed.body.data.status).toBe('PROCESSED');
    expect(processed.body.data.providerReference).toMatch(/^CODR-/);

    const finalDetail = await api()
      .get(`${API}/orders/${order.id}`)
      .set('Authorization', bearer(buyerAuth.token));
    expect(finalDetail.body.data.status).toBe('REFUNDED');
    expect(finalDetail.body.data.paymentStatus).toBe('REFUNDED');

    const refundAgain = await api()
      .patch(`${API}/admin/refunds/${refundId}`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ status: 'REJECTED' });
    expect(refundAgain.status).toBe(409);
    expect(refundAgain.body.code).toBe('REFUND_FINALIZED');

    const paymentStatus = await prisma.payment.findFirst({ where: { orderId: order.id } });
    expect(paymentStatus.status).toBe('REFUNDED');
  });

  it('rejects returns outside the configured return window', async () => {
    const { buyerAuth, sellerAuth, order } = await setupDeliveredCodOrder();
    await deliverAsSeller(sellerAuth.token, order.id);

    const old = new Date(Date.now() - (Number(process.env.RETURN_WINDOW_DAYS) + 2) * 24 * 60 * 60 * 1000);
    await prisma.order.update({ where: { id: order.id }, data: { deliveredAt: old, completedAt: old } });

    const expired = await api()
      .post(`${API}/orders/${order.id}/return`)
      .set('Authorization', bearer(buyerAuth.token))
      .send({ reason: 'The item stopped working after a while' });
    expect(expired.status).toBe(422);
    expect(expired.body.code).toBe('RETURN_WINDOW_EXPIRED');
  });

  it('allows buyers to dispute orders and admins to resolve disputes', async () => {
    const { buyerAuth, sellerAuth, order } = await setupDeliveredCodOrder();
    await deliverAsSeller(sellerAuth.token, order.id);

    const disputed = await api()
      .post(`${API}/orders/${order.id}/dispute`)
      .set('Authorization', bearer(buyerAuth.token))
      .send({ reason: 'Item is significantly different from the listing' });
    expect(disputed.status).toBe(200);
    expect(disputed.body.data.status).toBe('DISPUTED');

    const disputeAgain = await api()
      .post(`${API}/orders/${order.id}/dispute`)
      .set('Authorization', bearer(buyerAuth.token))
      .send({ reason: 'Still disputed' });
    expect(disputeAgain.status).toBe(409);

    const admin = await createAdmin();
    const adminAuth = await login(admin.email);

    const adminList = await api()
      .get(`${API}/admin/orders?status=DISPUTED`)
      .set('Authorization', bearer(adminAuth.token));
    expect(adminList.status).toBe(200);
    expect(adminList.body.data.map((o) => o.id)).toContain(order.id);

    const resolved = await api()
      .patch(`${API}/admin/orders/${order.id}/status`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ status: 'DELIVERED', note: 'Dispute reviewed and closed' });
    expect(resolved.status).toBe(200);
    expect(resolved.body.data.status).toBe('DELIVERED');

    const adminDetail = await api()
      .get(`${API}/admin/orders/${order.id}`)
      .set('Authorization', bearer(adminAuth.token));
    expect(adminDetail.status).toBe(200);
    expect(adminDetail.body.data.id).toBe(order.id);
  });

  it('serializes concurrent cancellations so every restock is applied', async () => {
    const buyer = await createUser();
    const seller = await createSalesperson();
    const category = await createCategory();
    const product = await createProduct({
      sellerId: seller.id,
      categoryId: category.id,
      price: 1000,
      stock: 5,
    });
    const address = await createAddress(buyer.id);
    const buyerAuth = await login(buyer.email);

    const orderIds = [];
    for (let index = 0; index < 5; index += 1) {
      const added = await addToCart(buyerAuth.token, product.id, 1);
      expect(added.status).toBe(200);
      const checkout = await api()
        .post(`${API}/cart/checkout`)
        .set('Authorization', bearer(buyerAuth.token))
        .send({ addressId: address.id, paymentMethod: 'COD' });
      expect(checkout.status).toBe(201);
      orderIds.push(checkout.body.data.orders[0].id);
    }

    const drained = await prisma.product.findUnique({ where: { id: product.id } });
    expect(drained.stock).toBe(0);
    expect(drained.status).toBe('SOLD');

    const cancellations = await Promise.all(
      orderIds.map((orderId) =>
        api()
          .post(`${API}/orders/${orderId}/cancel`)
          .set('Authorization', bearer(buyerAuth.token))
          .send({ reason: 'Concurrent cancellation' })
      )
    );
    expect(cancellations.every((res) => res.status === 200)).toBe(true);

    const restored = await prisma.product.findUnique({ where: { id: product.id } });
    expect(restored.stock).toBe(5);
    expect(restored.soldCount).toBe(0);
    expect(restored.status).toBe('APPROVED');
    expect(restored.availability).toBe(true);
  });

  it('hides orders from other buyers and sellers', async () => {
    const { order, sellerAuth, buyerAuth } = await setupDeliveredCodOrder();
    const otherBuyer = await createUser();
    const otherSeller = await createSalesperson();
    const otherBuyerAuth = await login(otherBuyer.email);
    const otherSellerAuth = await login(otherSeller.email);

    for (const [method, path, token, payload] of [
      ['get', `/orders/${order.id}`, otherBuyerAuth.token],
      ['post', `/orders/${order.id}/cancel`, otherBuyerAuth.token, {}],
      ['post', `/orders/${order.id}/return`, otherBuyerAuth.token, { reason: 'Not my order' }],
      ['post', `/orders/${order.id}/dispute`, otherBuyerAuth.token, { reason: 'Not mine' }],
      ['get', `/seller/orders/${order.id}`, otherSellerAuth.token],
      ['patch', `/seller/orders/${order.id}/status`, otherSellerAuth.token, { status: 'CONFIRMED' }],
    ]) {
      const req = api()[method](`${API}${path}`).set('Authorization', bearer(token));
      const res = await (payload ? req.send(payload) : req);
      expect(res.status).toBe(404);
    }

    const sellerOwn = await api()
      .get(`${API}/seller/orders/${order.id}`)
      .set('Authorization', bearer(sellerAuth.token));
    expect(sellerOwn.status).toBe(200);

    const buyerFilter = await api()
      .get(`${API}/orders?status=DELIVERED`)
      .set('Authorization', bearer(buyerAuth.token));
    expect(buyerFilter.status).toBe(200);
    expect(buyerFilter.body.data).toHaveLength(0);

    const unknownOrder = await api()
      .patch(`${API}/seller/orders/does-not-exist/status`)
      .set('Authorization', bearer(sellerAuth.token))
      .send({ status: 'CONFIRMED' });
    expect(unknownOrder.status).toBe(404);
  });
});
