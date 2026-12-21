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
  login,
  bearer,
  uid,
} from './helpers.js';

const productBody = (categoryId, overrides = {}) => ({
  title: `Vintage Item ${uid()}`,
  description: 'A well maintained secondhand item in great condition.',
  categoryId,
  condition: 'GOOD',
  price: 2500,
  location: 'Kathmandu',
  stock: 2,
  images: [{ url: 'https://example.com/item-1.jpg', isPrimary: true }],
  specifications: [{ name: 'Material', value: 'Cotton' }],
  ...overrides,
});

describe('Products & moderation', () => {
  it('supports the full seller listing lifecycle: create, submit, approve', async () => {
    const seller = await createSalesperson();
    const admin = await createAdmin();
    const category = await createCategory();
    const sellerAuth = await login(seller.email);
    const adminAuth = await login(admin.email);

    const created = await api()
      .post(`${API}/seller/products`)
      .set('Authorization', bearer(sellerAuth.token))
      .send(productBody(category.id, { title: 'Vintage Denim Jacket', price: 3200 }));
    expect(created.status).toBe(201);
    expect(created.body.data.status).toBe('DRAFT');
    expect(created.body.data.price).toBe(3200);
    expect(created.body.data.stock).toBe(2);
    expect(created.body.data.sellerId).toBe(seller.id);
    expect(created.body.data.slug).toMatch(/^vintage-denim-jacket-/);
    expect(created.body.data.images).toHaveLength(1);
    expect(created.body.data.images[0].isPrimary).toBe(true);
    expect(created.body.data.specifications).toEqual([
      expect.objectContaining({ name: 'Material', value: 'Cotton' }),
    ]);
    const productId = created.body.data.id;

    const hiddenFromPublic = await api().get(`${API}/products/${productId}`);
    expect(hiddenFromPublic.status).toBe(404);

    const submitted = await api()
      .post(`${API}/seller/products/${productId}/submit`)
      .set('Authorization', bearer(sellerAuth.token));
    expect(submitted.status).toBe(200);
    expect(submitted.body.data.status).toBe('PENDING');

    const duplicateSubmit = await api()
      .post(`${API}/seller/products/${productId}/submit`)
      .set('Authorization', bearer(sellerAuth.token));
    expect(duplicateSubmit.status).toBe(409);
    expect(duplicateSubmit.body.code).toBe('ALREADY_SUBMITTED');

    const pendingList = await api()
      .get(`${API}/admin/products?status=PENDING`)
      .set('Authorization', bearer(adminAuth.token));
    expect(pendingList.status).toBe(200);
    expect(pendingList.body.data.map((p) => p.id)).toContain(productId);

    const approved = await api()
      .patch(`${API}/admin/products/${productId}/approve`)
      .set('Authorization', bearer(adminAuth.token));
    expect(approved.status).toBe(200);
    expect(approved.body.data.status).toBe('APPROVED');
    expect(approved.body.data.approvedById).toBe(admin.id);
    expect(approved.body.data.isHidden).toBe(false);

    const approveAgain = await api()
      .patch(`${API}/admin/products/${productId}/approve`)
      .set('Authorization', bearer(adminAuth.token));
    expect(approveAgain.status).toBe(409);
    expect(approveAgain.body.code).toBe('INVALID_PRODUCT_STATE');

    const publicDetail = await api().get(`${API}/products/${productId}`);
    expect(publicDetail.status).toBe(200);
    expect(publicDetail.body.data.title).toBe('Vintage Denim Jacket');

    const notification = await prisma.notification.findFirst({
      where: { userId: seller.id, type: 'PRODUCT_APPROVED' },
    });
    expect(notification).toBeTruthy();

    const adminDetail = await api()
      .get(`${API}/admin/products/${productId}`)
      .set('Authorization', bearer(adminAuth.token));
    expect(adminDetail.status).toBe(200);
    expect(adminDetail.body.data.moderationHistory[0].action).toBe('APPROVED');
    expect(adminDetail.body.data.history.length).toBeGreaterThanOrEqual(3);

    const audit = await prisma.auditLog.findFirst({
      where: { action: 'product.approved', entityId: productId },
    });
    expect(audit).toBeTruthy();
  });

  it('validates product creation payloads', async () => {
    const seller = await createSalesperson();
    const sellerAuth = await login(seller.email);
    const category = await createCategory();

    const cases = [
      productBody(category.id, { title: 'ab' }),
      productBody(category.id, { description: 'short' }),
      productBody(category.id, { price: 0 }),
      productBody(category.id, { stock: 0 }),
      productBody(category.id, { originalPrice: 1000, price: 2000 }),
      productBody(category.id, { condition: 'BROKEN' }),
      productBody(category.id, {
        images: [
          { url: 'https://example.com/same.jpg' },
          { url: 'https://example.com/SAME.jpg' },
        ],
      }),
      productBody(category.id, {
        specifications: [
          { name: 'Size', value: 'M' },
          { name: 'size', value: 'L' },
        ],
      }),
    ];
    for (const payload of cases) {
      const res = await api()
        .post(`${API}/seller/products`)
        .set('Authorization', bearer(sellerAuth.token))
        .send(payload);
      expect(res.status).toBe(422);
      expect(res.body.code).toBe('VALIDATION_ERROR');
    }

    const inactiveCategory = await createCategory({ isActive: false });
    const badCategory = await api()
      .post(`${API}/seller/products`)
      .set('Authorization', bearer(sellerAuth.token))
      .send(productBody(inactiveCategory.id));
    expect(badCategory.status).toBe(422);
    expect(badCategory.body.code).toBe('INVALID_CATEGORY');

    const missingCategory = await api()
      .post(`${API}/seller/products`)
      .set('Authorization', bearer(sellerAuth.token))
      .send(productBody('missing-category'));
    expect(missingCategory.status).toBe(422);
    expect(missingCategory.body.code).toBe('INVALID_CATEGORY');
  });

  it('enforces requirements on submit and supports rejection + resubmission', async () => {
    const seller = await createSalesperson();
    const admin = await createAdmin();
    const category = await createCategory();
    const sellerAuth = await login(seller.email);
    const adminAuth = await login(admin.email);

    const noImages = await api()
      .post(`${API}/seller/products`)
      .set('Authorization', bearer(sellerAuth.token))
      .send(productBody(category.id, { images: undefined }));
    expect(noImages.status).toBe(201);
    const submitNoImages = await api()
      .post(`${API}/seller/products/${noImages.body.data.id}/submit`)
      .set('Authorization', bearer(sellerAuth.token));
    expect(submitNoImages.status).toBe(422);
    expect(submitNoImages.body.code).toBe('IMAGE_REQUIRED');

    const product = await createProduct({ sellerId: seller.id, categoryId: category.id, status: 'DRAFT' });
    const submitted = await api()
      .post(`${API}/seller/products/${product.id}/submit`)
      .set('Authorization', bearer(sellerAuth.token));
    expect(submitted.status).toBe(200);

    const rejected = await api()
      .patch(`${API}/admin/products/${product.id}/reject`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ reason: 'Photos do not match the description' });
    expect(rejected.status).toBe(200);
    expect(rejected.body.data.status).toBe('REJECTED');
    expect(rejected.body.data.rejectionReason).toBe('Photos do not match the description');

    const rejectAgain = await api()
      .patch(`${API}/admin/products/${product.id}/reject`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ reason: 'Still wrong' });
    expect(rejectAgain.status).toBe(409);
    expect(rejectAgain.body.code).toBe('INVALID_PRODUCT_STATE');

    const reasonRequired = await api()
      .patch(`${API}/admin/products/${product.id}/reject`)
      .set('Authorization', bearer(adminAuth.token))
      .send({});
    expect(reasonRequired.status).toBe(422);

    const publicRejected = await api().get(`${API}/products/${product.id}`);
    expect(publicRejected.status).toBe(404);

    const updated = await api()
      .patch(`${API}/seller/products/${product.id}`)
      .set('Authorization', bearer(sellerAuth.token))
      .send({
        description: 'Updated description that accurately matches the photos shown.',
        images: [{ url: 'https://example.com/new-photo.jpg' }],
      });
    expect(updated.status).toBe(200);
    expect(updated.body.data.status).toBe('REJECTED');

    const resubmitted = await api()
      .post(`${API}/seller/products/${product.id}/submit`)
      .set('Authorization', bearer(sellerAuth.token));
    expect(resubmitted.status).toBe(200);
    expect(resubmitted.body.data.status).toBe('PENDING');
  });

  it('sends approved-product edits back to moderation and preserves draft edits', async () => {
    const seller = await createSalesperson();
    const admin = await createAdmin();
    const category = await createCategory();
    const sellerAuth = await login(seller.email);
    const adminAuth = await login(admin.email);
    const product = await createProduct({ sellerId: seller.id, categoryId: category.id });

    const edit = await api()
      .patch(`${API}/seller/products/${product.id}`)
      .set('Authorization', bearer(sellerAuth.token))
      .send({ price: 1800, title: 'Edited Product Title' });
    expect(edit.status).toBe(200);
    expect(edit.body.data.status).toBe('PENDING');
    expect(edit.body.data.price).toBe(1800);
    expect(edit.body.data.approvedAt).toBeNull();

    const hiddenWhilePending = await api().get(`${API}/products/${product.id}`);
    expect(hiddenWhilePending.status).toBe(404);

    await api()
      .patch(`${API}/admin/products/${product.id}/approve`)
      .set('Authorization', bearer(adminAuth.token));

    const availabilityOnly = await api()
      .patch(`${API}/seller/products/${product.id}`)
      .set('Authorization', bearer(sellerAuth.token))
      .send({ availability: false });
    expect(availabilityOnly.status).toBe(200);
    expect(availabilityOnly.body.data.status).toBe('APPROVED');
    expect(availabilityOnly.body.data.availability).toBe(false);

    const hiddenByAvailability = await api().get(`${API}/products/${product.id}`);
    expect(hiddenByAvailability.status).toBe(200);
    expect(hiddenByAvailability.body.data.availability).toBe(false);

    const publicListExcludes = await api().get(`${API}/products?limit=50`);
    expect(publicListExcludes.body.data.some((p) => p.id === product.id)).toBe(false);

    await api()
      .patch(`${API}/seller/products/${product.id}`)
      .set('Authorization', bearer(sellerAuth.token))
      .send({ availability: true });

    const emptyUpdate = await api()
      .patch(`${API}/seller/products/${product.id}`)
      .set('Authorization', bearer(sellerAuth.token))
      .send({});
    expect(emptyUpdate.status).toBe(422);

    const removeAllImages = await api()
      .patch(`${API}/seller/products/${product.id}`)
      .set('Authorization', bearer(sellerAuth.token))
      .send({ images: [] });
    expect(removeAllImages.status).toBe(422);
    expect(removeAllImages.body.code).toBe('IMAGE_REQUIRED');
  });

  it('prevents sellers from managing listings they do not own', async () => {
    const owner = await createSalesperson();
    const other = await createSalesperson();
    const category = await createCategory();
    const product = await createProduct({ sellerId: owner.id, categoryId: category.id, status: 'DRAFT' });
    const otherAuth = await login(other.email);
    const ownerAuth = await login(owner.email);

    const list = await api()
      .get(`${API}/seller/products`)
      .set('Authorization', bearer(otherAuth.token));
    expect(list.status).toBe(200);
    expect(list.body.data).toHaveLength(0);

    for (const [method, path, payload] of [
      ['get', `/seller/products/${product.id}`],
      ['patch', `/seller/products/${product.id}`, { price: 2000 }],
      ['post', `/seller/products/${product.id}/submit`],
      ['patch', `/seller/products/${product.id}/stock`, { stock: 10 }],
      ['delete', `/seller/products/${product.id}`],
      ['get', `/seller/products/${product.id}/stats`],
    ]) {
      const req = api()[method](`${API}${path}`).set('Authorization', bearer(otherAuth.token));
      const res = await (payload ? req.send(payload) : req);
      expect([403, 404]).toContain(res.status);
      if (res.status === 403) expect(res.body.code).toBe('PRODUCT_OWNERSHIP_VIOLATION');
    }

    const ownerDetail = await api()
      .get(`${API}/seller/products/${product.id}`)
      .set('Authorization', bearer(ownerAuth.token));
    expect(ownerDetail.status).toBe(200);
  });

  it('manages stock and transitions between APPROVED and SOLD', async () => {
    const seller = await createSalesperson();
    const category = await createCategory();
    const product = await createProduct({ sellerId: seller.id, categoryId: category.id, stock: 2 });
    const sellerAuth = await login(seller.email);

    const soldOut = await api()
      .patch(`${API}/seller/products/${product.id}/stock`)
      .set('Authorization', bearer(sellerAuth.token))
      .send({ stock: 0 });
    expect(soldOut.status).toBe(200);
    expect(soldOut.body.data.stock).toBe(0);
    expect(soldOut.body.data.status).toBe('SOLD');
    expect(soldOut.body.data.availability).toBe(false);

    const publicSold = await api().get(`${API}/products/${product.id}`);
    expect(publicSold.status).toBe(404);

    const restocked = await api()
      .patch(`${API}/seller/products/${product.id}/stock`)
      .set('Authorization', bearer(sellerAuth.token))
      .send({ stock: 4 });
    expect(restocked.status).toBe(200);
    expect(restocked.body.data.stock).toBe(4);
    expect(restocked.body.data.status).toBe('APPROVED');
    expect(restocked.body.data.availability).toBe(true);

    const publicBack = await api().get(`${API}/products/${product.id}`);
    expect(publicBack.status).toBe(200);

    const negative = await api()
      .patch(`${API}/seller/products/${product.id}/stock`)
      .set('Authorization', bearer(sellerAuth.token))
      .send({ stock: -1 });
    expect(negative.status).toBe(422);

    const stats = await api()
      .get(`${API}/seller/products/${product.id}/stats`)
      .set('Authorization', bearer(sellerAuth.token));
    expect(stats.status).toBe(200);
    expect(stats.body.data.stock).toBe(4);
    expect(stats.body.data.viewsCount).toBeGreaterThanOrEqual(1);
  });

  it('soft-deletes seller products and removes them from carts and listings', async () => {
    const seller = await createSalesperson();
    const buyer = await createUser();
    const category = await createCategory();
    const product = await createProduct({ sellerId: seller.id, categoryId: category.id });
    const sellerAuth = await login(seller.email);
    const buyerAuth = await login(buyer.email);

    await api()
      .post(`${API}/cart/items`)
      .set('Authorization', bearer(buyerAuth.token))
      .send({ productId: product.id, quantity: 1 });

    const deleted = await api()
      .delete(`${API}/seller/products/${product.id}`)
      .set('Authorization', bearer(sellerAuth.token));
    expect(deleted.status).toBe(200);
    expect(deleted.body.data.deleted).toBe(true);

    const row = await prisma.product.findUnique({ where: { id: product.id } });
    expect(row.status).toBe('ARCHIVED');
    expect(row.deletedAt).toBeTruthy();
    expect(row.isHidden).toBe(true);

    const cartItems = await prisma.cartItem.count({ where: { productId: product.id } });
    expect(cartItems).toBe(0);

    const sellerDetail = await api()
      .get(`${API}/seller/products/${product.id}`)
      .set('Authorization', bearer(sellerAuth.token));
    expect(sellerDetail.status).toBe(404);

    const sellerList = await api()
      .get(`${API}/seller/products`)
      .set('Authorization', bearer(sellerAuth.token));
    expect(sellerList.body.data).toHaveLength(0);

    const publicDetail = await api().get(`${API}/products/${product.id}`);
    expect(publicDetail.status).toBe(404);
  });

  it('lets admins hide, unhide and delete approved products', async () => {
    const seller = await createSalesperson();
    const admin = await createAdmin();
    const category = await createCategory();
    const product = await createProduct({ sellerId: seller.id, categoryId: category.id });
    const adminAuth = await login(admin.email);

    const hide = await api()
      .patch(`${API}/admin/products/${product.id}/hide`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ reason: 'Suspicious listing details' });
    expect(hide.status).toBe(200);
    expect(hide.body.data.isHidden).toBe(true);

    const publicHidden = await api().get(`${API}/products/${product.id}`);
    expect(publicHidden.status).toBe(404);

    const hideAgain = await api()
      .patch(`${API}/admin/products/${product.id}/hide`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ reason: 'Again' });
    expect(hideAgain.status).toBe(409);
    expect(hideAgain.body.code).toBe('ALREADY_HIDDEN');

    const unhide = await api()
      .patch(`${API}/admin/products/${product.id}/unhide`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ reason: 'Reviewed and cleared' });
    expect(unhide.status).toBe(200);
    expect(unhide.body.data.isHidden).toBe(false);

    const publicVisible = await api().get(`${API}/products/${product.id}`);
    expect(publicVisible.status).toBe(200);

    const unhideAgain = await api()
      .patch(`${API}/admin/products/${product.id}/unhide`)
      .set('Authorization', bearer(adminAuth.token));
    expect(unhideAgain.status).toBe(409);
    expect(unhideAgain.body.code).toBe('NOT_HIDDEN');

    const deleted = await api()
      .delete(`${API}/admin/products/${product.id}`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ reason: 'Prohibited item' });
    expect(deleted.status).toBe(200);
    expect(deleted.body.data.deleted).toBe(true);

    const adminDetail = await api()
      .get(`${API}/admin/products/${product.id}`)
      .set('Authorization', bearer(adminAuth.token));
    expect(adminDetail.status).toBe(200);
    expect(adminDetail.body.data.status).toBe('ARCHIVED');
  });

  it('filters, searches, sorts and paginates public products', async () => {
    const seller = await createSalesperson();
    const category = await createCategory({ name: 'Electronics', slug: `electronics-${uid()}` });
    const child = await createCategory({
      name: 'Phones',
      slug: `phones-${uid()}`,
      parentId: category.id,
    });
    const otherCategory = await createCategory({ name: 'Books', slug: `books-${uid()}` });

    const cheap = await createProduct({
      sellerId: seller.id,
      categoryId: category.id,
      title: 'Budget Smartphone',
      price: 5000,
      condition: 'FAIR',
      location: 'Pokhara',
      ratingAvg: 3.5,
      negotiable: true,
    });
    const mid = await createProduct({
      sellerId: seller.id,
      categoryId: child.id,
      title: 'Midrange Smartphone',
      price: 12000,
      condition: 'GOOD',
      location: 'Kathmandu',
      ratingAvg: 4.8,
      brand: 'Samsung',
    });
    const expensive = await createProduct({
      sellerId: seller.id,
      categoryId: otherCategory.id,
      title: 'Rare First Edition Book',
      price: 25000,
      condition: 'LIKE_NEW',
      location: 'Kathmandu',
      ratingAvg: 4.9,
    });

    // These must never appear in public browsing.
    const pending = await createProduct({
      sellerId: seller.id,
      categoryId: category.id,
      title: 'Pending Phone',
      status: 'PENDING',
    });
    const hidden = await createProduct({
      sellerId: seller.id,
      categoryId: category.id,
      title: 'Hidden Phone',
      price: 1,
    });
    await prisma.product.update({ where: { id: hidden.id }, data: { isHidden: true } });
    const unavailable = await createProduct({
      sellerId: seller.id,
      categoryId: category.id,
      title: 'Unavailable Phone',
      price: 1,
    });
    await prisma.product.update({ where: { id: unavailable.id }, data: { availability: false } });

    const all = await api().get(`${API}/products?limit=50`);
    expect(all.status).toBe(200);
    expect(all.body.data.map((p) => p.id).sort()).toEqual([cheap.id, expensive.id, mid.id].sort());
    expect(all.body.meta.total).toBe(3);
    expect(all.body.meta.page).toBe(1);

    const search = await api().get(`${API}/products?q=smartphone`);
    expect(search.body.data.map((p) => p.id).sort()).toEqual([cheap.id, mid.id].sort());

    const brand = await api().get(`${API}/products?q=samsung`);
    expect(brand.body.data.map((p) => p.id)).toEqual([mid.id]);

    const byParentCategory = await api().get(`${API}/products?category=${category.slug}`);
    expect(byParentCategory.body.data.map((p) => p.id).sort()).toEqual([cheap.id, mid.id].sort());

    const byChildCategory = await api().get(`${API}/products?categoryId=${child.id}`);
    expect(byChildCategory.body.data.map((p) => p.id)).toEqual([mid.id]);

    const byPrice = await api().get(`${API}/products?minPrice=6000&maxPrice=20000`);
    expect(byPrice.body.data.map((p) => p.id)).toEqual([mid.id]);

    const byCondition = await api().get(`${API}/products?condition=FAIR`);
    expect(byCondition.body.data.map((p) => p.id)).toEqual([cheap.id]);

    const byLocation = await api().get(`${API}/products?location=kat`);
    expect(byLocation.body.data.map((p) => p.id).sort()).toEqual([expensive.id, mid.id].sort());

    const byNegotiable = await api().get(`${API}/products?negotiable=true`);
    expect(byNegotiable.body.data.map((p) => p.id)).toEqual([cheap.id]);

    const byRating = await api().get(`${API}/products?minRating=4.5`);
    expect(byRating.body.data.map((p) => p.id).sort()).toEqual([expensive.id, mid.id].sort());

    const priceAsc = await api().get(`${API}/products?sort=price-asc`);
    expect(priceAsc.body.data.map((p) => p.id)).toEqual([cheap.id, mid.id, expensive.id]);

    const priceDesc = await api().get(`${API}/products?sort=price-desc`);
    expect(priceDesc.body.data.map((p) => p.id)).toEqual([expensive.id, mid.id, cheap.id]);

    const page1 = await api().get(`${API}/products?sort=price-asc&page=1&limit=2`);
    expect(page1.body.data).toHaveLength(2);
    expect(page1.body.meta.total).toBe(3);
    expect(page1.body.meta.totalPages).toBe(2);
    expect(page1.body.data.every((p) => ![pending.id, hidden.id, unavailable.id].includes(p.id))).toBe(true);

    const page2 = await api().get(`${API}/products?sort=price-asc&page=2&limit=2`);
    expect(page2.body.data).toHaveLength(1);
    expect(page2.body.data[0].id).toBe(expensive.id);

    const invalidSort = await api().get(`${API}/products?sort=cheapest`);
    expect(invalidSort.status).toBe(422);

    const detail = await api().get(`${API}/products/${mid.id}`);
    expect(detail.status).toBe(200);
    expect(detail.body.data.viewsCount).toBe(1);
    const detailAgain = await api().get(`${API}/products/${mid.id}`);
    expect(detailAgain.body.data.viewsCount).toBe(2);

    const notFound = await api().get(`${API}/products/does-not-exist`);
    expect(notFound.status).toBe(404);
  });

  it('hides approved products when their category is deactivated and restores them on reactivation', async () => {
    const seller = await createSalesperson();
    const admin = await createAdmin();
    const category = await createCategory({ name: 'Seasonal', slug: `seasonal-${uid()}` });
    const product = await createProduct({
      sellerId: seller.id,
      categoryId: category.id,
      title: 'Category Gated Product',
    });
    const sellerAuth = await login(seller.email);
    const adminAuth = await login(admin.email);

    const visibleBefore = await api().get(`${API}/products/${product.id}`);
    expect(visibleBefore.status).toBe(200);
    const listBefore = await api().get(`${API}/products?limit=50`);
    expect(listBefore.body.data.map((item) => item.id)).toContain(product.id);
    const sellerBefore = await api().get(`${API}/salespeople/${seller.id}`);
    expect(sellerBefore.status).toBe(200);
    expect(sellerBefore.body.data.stats.activeListings).toBe(1);

    const deactivated = await api()
      .patch(`${API}/admin/categories/${category.id}`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ isActive: false });
    expect(deactivated.status).toBe(200);
    expect(deactivated.body.data.isActive).toBe(false);

    const hiddenDetail = await api().get(`${API}/products/${product.id}`);
    expect(hiddenDetail.status).toBe(404);
    const listAfter = await api().get(`${API}/products?limit=50`);
    expect(listAfter.body.data.some((item) => item.id === product.id)).toBe(false);
    const byInactiveCategory = await api().get(`${API}/products?category=${category.slug}`);
    expect(byInactiveCategory.status).toBe(200);
    expect(byInactiveCategory.body.data).toEqual([]);
    const byInactiveCategoryId = await api().get(`${API}/products?categoryId=${category.id}`);
    expect(byInactiveCategoryId.status).toBe(200);
    expect(byInactiveCategoryId.body.data).toEqual([]);
    const sellerAfter = await api().get(`${API}/salespeople/${seller.id}`);
    expect(sellerAfter.body.data.stats.activeListings).toBe(0);

    // Internal seller/admin views still expose the listing without changing its state.
    const sellerDetail = await api()
      .get(`${API}/seller/products/${product.id}`)
      .set('Authorization', bearer(sellerAuth.token));
    expect(sellerDetail.status).toBe(200);
    expect(sellerDetail.body.data.status).toBe('APPROVED');

    const reactivated = await api()
      .patch(`${API}/admin/categories/${category.id}`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ isActive: true });
    expect(reactivated.status).toBe(200);

    const visibleAgain = await api().get(`${API}/products/${product.id}`);
    expect(visibleAgain.status).toBe(200);
    const listAgain = await api().get(`${API}/products?limit=50`);
    expect(listAgain.body.data.map((item) => item.id)).toContain(product.id);
    const sellerAgain = await api().get(`${API}/salespeople/${seller.id}`);
    expect(sellerAgain.body.data.stats.activeListings).toBe(1);
  });
});
