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
  placeCodOrder,
  deliverAsSeller,
} from './helpers.js';

async function createDeliveredPurchase(overrides = {}) {
  const buyer = await createUser();
  const seller = await createSalesperson();
  const category = await createCategory();
  const product = await createProduct({
    sellerId: seller.id,
    categoryId: category.id,
    price: overrides.price ?? 1000,
    stock: 5,
  });
  const address = await createAddress(buyer.id);
  const buyerAuth = await login(buyer.email);
  const sellerAuth = await login(seller.email);

  const order = await placeCodOrder({
    buyerToken: buyerAuth.token,
    addressId: address.id,
    productId: product.id,
  });
  await deliverAsSeller(sellerAuth.token, order.id);

  const detail = await api()
    .get(`${API}/orders/${order.id}`)
    .set('Authorization', bearer(buyerAuth.token));
  expect(detail.status).toBe(200);
  return {
    buyer,
    seller,
    category,
    product,
    order: detail.body.data,
    orderItemId: detail.body.data.items[0].id,
    buyerAuth,
    sellerAuth,
  };
}

describe('Reviews & moderation', () => {
  it('creates a pending review only for a delivered purchase and moderates it through approval', async () => {
    const { buyer, product, orderItemId, buyerAuth } = await createDeliveredPurchase();
    const admin = await createAdmin();
    const adminAuth = await login(admin.email);

    const tooBig = await api()
      .post(`${API}/reviews`)
      .set('Authorization', bearer(buyerAuth.token))
      .send({ orderItemId, rating: 6, comment: 'Impossible rating' });
    expect(tooBig.status).toBe(422);

    const created = await api()
      .post(`${API}/reviews`)
      .set('Authorization', bearer(buyerAuth.token))
      .send({ orderItemId, rating: 5, comment: '  Great product, works perfectly!  ' });
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({
      productId: product.id,
      orderItemId,
      customerId: buyer.id,
      rating: 5,
      comment: 'Great product, works perfectly!',
      status: 'PENDING',
    });

    // Pending reviews are not visible publicly and do not affect ratings.
    const publicBefore = await api().get(`${API}/products/${product.id}/reviews`);
    expect(publicBefore.status).toBe(200);
    expect(publicBefore.body.data).toHaveLength(0);
    expect(publicBefore.body.meta).toMatchObject({ averageRating: 0, totalReviews: 0 });

    const beforeModeration = await prisma.product.findUnique({ where: { id: product.id } });
    expect(Number(beforeModeration.ratingAvg)).toBe(0);
    expect(beforeModeration.reviewCount).toBe(0);

    // Duplicate review for the same item/product is rejected.
    const duplicate = await api()
      .post(`${API}/reviews`)
      .set('Authorization', bearer(buyerAuth.token))
      .send({ orderItemId, rating: 4 });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.code).toBe('ALREADY_REVIEWED');

    // Only USER role can submit reviews.
    const sellerAuth = await login((await createSalesperson()).email);
    const sellerAttempt = await api()
      .post(`${API}/reviews`)
      .set('Authorization', bearer(sellerAuth.token))
      .send({ orderItemId, rating: 4 });
    expect(sellerAttempt.status).toBe(403);

    const list = await api()
      .get(`${API}/admin/reviews?status=PENDING&productId=${product.id}`)
      .set('Authorization', bearer(adminAuth.token));
    expect(list.status).toBe(200);
    expect(list.body.data).toHaveLength(1);

    const rejectNoReason = await api()
      .patch(`${API}/admin/reviews/${created.body.data.id}`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ status: 'REJECTED' });
    expect(rejectNoReason.status).toBe(422);
    expect(rejectNoReason.body.code).toBe('REASON_REQUIRED');

    const approved = await api()
      .patch(`${API}/admin/reviews/${created.body.data.id}`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ status: 'APPROVED' });
    expect(approved.status).toBe(200);
    expect(approved.body.data.status).toBe('APPROVED');
    expect(approved.body.data.moderatedById).toBe(admin.id);
    expect(approved.body.data.moderatedAt).toBeTruthy();
    expect(approved.body.data.productRating).toEqual({ ratingAvg: 5, reviewCount: 1 });

    const afterModeration = await prisma.product.findUnique({ where: { id: product.id } });
    expect(Number(afterModeration.ratingAvg)).toBe(5);
    expect(afterModeration.reviewCount).toBe(1);

    const publicAfter = await api().get(`${API}/products/${product.id}/reviews`);
    expect(publicAfter.status).toBe(200);
    expect(publicAfter.body.data).toHaveLength(1);
    expect(publicAfter.body.data[0]).toMatchObject({
      productId: product.id,
      rating: 5,
      comment: 'Great product, works perfectly!',
    });
    expect(publicAfter.body.data[0].customer).toMatchObject({ id: buyer.id });
    expect(publicAfter.body.meta).toMatchObject({ averageRating: 5, totalReviews: 1 });

    const notification = await prisma.notification.findFirst({
      where: { userId: buyer.id, type: 'REVIEW_MODERATED' },
    });
    expect(notification).toBeTruthy();

    const audit = await prisma.auditLog.findFirst({
      where: { action: 'review.approved', entityId: created.body.data.id },
    });
    expect(audit.actorId).toBe(admin.id);

    const approveAgain = await api()
      .patch(`${API}/admin/reviews/${created.body.data.id}`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ status: 'APPROVED' });
    expect(approveAgain.status).toBe(409);
    expect(approveAgain.body.code).toBe('DUPLICATE_REVIEW_ACTION');

    // The product's public summary reflects the new rating.
    const productDetail = await api().get(`${API}/products/${product.id}`);
    expect(productDetail.status).toBe(200);
    expect(productDetail.body.data.ratingAvg).toBe(5);
    expect(productDetail.body.data.reviewCount).toBe(1);
  });

  it('rejects reviews for undelivered orders and non-purchased/foreign items', async () => {
    const buyer = await createUser();
    const seller = await createSalesperson();
    const category = await createCategory();
    const product = await createProduct({ sellerId: seller.id, categoryId: category.id });
    const address = await createAddress(buyer.id);
    const buyerAuth = await login(buyer.email);
    const sellerAuth = await login(seller.email);

    const pendingOrder = await placeCodOrder({
      buyerToken: buyerAuth.token,
      addressId: address.id,
      productId: product.id,
    });

    const pendingDetail = await api()
      .get(`${API}/orders/${pendingOrder.id}`)
      .set('Authorization', bearer(buyerAuth.token));
    const pendingItemId = pendingDetail.body.data.items[0].id;

    const notDelivered = await api()
      .post(`${API}/reviews`)
      .set('Authorization', bearer(buyerAuth.token))
      .send({ orderItemId: pendingItemId, rating: 4 });
    expect(notDelivered.status).toBe(422);
    expect(notDelivered.body.code).toBe('REVIEW_NOT_ELIGIBLE');

    const missingItem = await api()
      .post(`${API}/reviews`)
      .set('Authorization', bearer(buyerAuth.token))
      .send({ orderItemId: 'does-not-exist', rating: 4 });
    expect(missingItem.status).toBe(404);

    // Another buyer cannot review an item from someone else's order.
    const otherBuyer = await createUser();
    const otherAuth = await login(otherBuyer.email);
    const foreign = await api()
      .post(`${API}/reviews`)
      .set('Authorization', bearer(otherAuth.token))
      .send({ orderItemId: pendingItemId, rating: 4 });
    expect(foreign.status).toBe(404);

    // Sellers/admins cannot use the public product reviews route? It is public.
    const publicReviews = await api().get(`${API}/products/${product.id}/reviews`);
    expect(publicReviews.status).toBe(200);

    // A product that isn't publicly listed returns 404 for reviews.
    const hidden = await createProduct({
      sellerId: seller.id,
      categoryId: category.id,
      isHidden: true,
    });
    const hiddenReviews = await api().get(`${API}/products/${hidden.id}/reviews`);
    expect(hiddenReviews.status).toBe(404);

    expect(sellerAuth.token).toBeTruthy();
  });

  it('supports rejecting a pending review with a reason and recalculating the average across reviews', async () => {
    const first = await createDeliveredPurchase();
    const admin = await createAdmin();
    const adminAuth = await login(admin.email);

    const review1 = await api()
      .post(`${API}/reviews`)
      .set('Authorization', bearer(first.buyerAuth.token))
      .send({ orderItemId: first.orderItemId, rating: 4 });
    expect(review1.status).toBe(201);

    const approve1 = await api()
      .patch(`${API}/admin/reviews/${review1.body.data.id}`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ status: 'APPROVED' });
    expect(approve1.status).toBe(200);

    // Second buyer purchases and reviews the same product.
    const secondBuyer = await createUser();
    const secondAuth = await login(secondBuyer.email);
    const secondAddress = await createAddress(secondBuyer.id);
    const secondOrder = await placeCodOrder({
      buyerToken: secondAuth.token,
      addressId: secondAddress.id,
      productId: first.product.id,
    });
    await deliverAsSeller(first.sellerAuth.token, secondOrder.id);
    const secondDetail = await api()
      .get(`${API}/orders/${secondOrder.id}`)
      .set('Authorization', bearer(secondAuth.token));
    const secondItemId = secondDetail.body.data.items[0].id;

    const review2 = await api()
      .post(`${API}/reviews`)
      .set('Authorization', bearer(secondAuth.token))
      .send({ orderItemId: secondItemId, rating: 2, comment: 'Not as described' });
    expect(review2.status).toBe(201);
    expect(review2.body.data.comment).toBe('Not as described');

    const reject = await api()
      .patch(`${API}/admin/reviews/${review2.body.data.id}`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ status: 'REJECTED', reason: 'Abusive language' });
    expect(reject.status).toBe(200);
    expect(reject.body.data).toMatchObject({
      status: 'REJECTED',
      moderationReason: 'Abusive language',
    });
    expect(reject.body.data.productRating).toEqual({ ratingAvg: 4, reviewCount: 1 });

    const product = await prisma.product.findUnique({ where: { id: first.product.id } });
    expect(Number(product.ratingAvg)).toBe(4);
    expect(product.reviewCount).toBe(1);

    const publicReviews = await api().get(`${API}/products/${first.product.id}/reviews`);
    expect(publicReviews.body.data).toHaveLength(1);
    expect(publicReviews.body.meta).toMatchObject({ averageRating: 4, totalReviews: 1 });

    const rejectAgain = await api()
      .patch(`${API}/admin/reviews/${review2.body.data.id}`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ status: 'REJECTED', reason: 'Again' });
    expect(rejectAgain.status).toBe(409);
    expect(rejectAgain.body.code).toBe('DUPLICATE_REVIEW_ACTION');

    const secondNotif = await prisma.notification.findFirst({
      where: { userId: secondBuyer.id, type: 'REVIEW_MODERATED' },
    });
    expect(secondNotif.body).toContain('Abusive language');

    const unknown = await api()
      .patch(`${API}/admin/reviews/does-not-exist`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ status: 'APPROVED' });
    expect(unknown.status).toBe(404);
  });
});
