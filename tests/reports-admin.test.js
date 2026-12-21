import { describe, it, expect } from 'vitest';
import {
  api,
  API,
  prisma,
  uid,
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
  deliverAsSeller,
} from './helpers.js';

async function expectOk(res, status = 200) {
  if (res.status !== status) {
    throw new Error(`Expected ${status} but got ${res.status}: ${JSON.stringify(res.body)}`);
  }
  return res;
}

describe('Reports', () => {
  it('creates reports for products, salespeople, users and orders with scoping and duplicate rules', async () => {
    const buyer = await createUser();
    const otherBuyer = await createUser();
    const seller = await createSalesperson();
    const category = await createCategory();
    const product = await createProduct({ sellerId: seller.id, categoryId: category.id });
    const buyerAuth = await login(buyer.email);
    const otherAuth = await login(otherBuyer.email);
    const sellerAuth = await login(seller.email);

    const address = await createAddress(buyer.id);
    const order = await placeCodOrder({
      buyerToken: buyerAuth.token,
      addressId: address.id,
      productId: product.id,
    });

    const ownProduct = await api()
      .post(`${API}/reports`)
      .set('Authorization', bearer(sellerAuth.token))
      .send({ targetType: 'PRODUCT', targetId: product.id, reason: 'My own listing' });
    expect(ownProduct.status).toBe(400);
    expect(ownProduct.body.code).toBe('CANNOT_REPORT_OWN_PRODUCT');

    const selfUser = await api()
      .post(`${API}/reports`)
      .set('Authorization', bearer(buyerAuth.token))
      .send({ targetType: 'USER', targetId: buyer.id, reason: 'Reporting myself' });
    expect(selfUser.status).toBe(400);
    expect(selfUser.body.code).toBe('CANNOT_REPORT_SELF');

    const selfSalesperson = await api()
      .post(`${API}/reports`)
      .set('Authorization', bearer(sellerAuth.token))
      .send({ targetType: 'SALESPERSON', targetId: seller.id, reason: 'Reporting myself' });
    expect(selfSalesperson.status).toBe(400);
    expect(selfSalesperson.body.code).toBe('CANNOT_REPORT_SELF');

    const invalidType = await api()
      .post(`${API}/reports`)
      .set('Authorization', bearer(buyerAuth.token))
      .send({ targetType: 'REVIEW', targetId: product.id, reason: 'Not a valid type' });
    expect(invalidType.status).toBe(422);

    const shortReason = await api()
      .post(`${API}/reports`)
      .set('Authorization', bearer(buyerAuth.token))
      .send({ targetType: 'PRODUCT', targetId: product.id, reason: 'no' });
    expect(shortReason.status).toBe(422);

    const missingProduct = await api()
      .post(`${API}/reports`)
      .set('Authorization', bearer(buyerAuth.token))
      .send({ targetType: 'PRODUCT', targetId: 'does-not-exist', reason: 'Fake product report' });
    expect(missingProduct.status).toBe(404);

    const missingSeller = await api()
      .post(`${API}/reports`)
      .set('Authorization', bearer(buyerAuth.token))
      .send({ targetType: 'SALESPERSON', targetId: 'does-not-exist', reason: 'Fake seller report' });
    expect(missingSeller.status).toBe(404);

    const productReport = await api()
      .post(`${API}/reports`)
      .set('Authorization', bearer(buyerAuth.token))
      .send({
        targetType: 'PRODUCT',
        targetId: product.id,
        reason: 'Counterfeit item',
        description: 'The item looks fake.',
      });
    expect(productReport.status).toBe(201);
    expect(productReport.body.data).toMatchObject({
      reporterId: buyer.id,
      targetType: 'PRODUCT',
      targetId: product.id,
      productId: product.id,
      reportedUserId: seller.id,
      orderId: null,
      reason: 'Counterfeit item',
      description: 'The item looks fake.',
      status: 'OPEN',
      resolvedById: null,
      resolvedAt: null,
    });

    const duplicate = await api()
      .post(`${API}/reports`)
      .set('Authorization', bearer(buyerAuth.token))
      .send({ targetType: 'PRODUCT', targetId: product.id, reason: 'Duplicate report' });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.code).toBe('DUPLICATE_REPORT');

    const sellerReport = await api()
      .post(`${API}/reports`)
      .set('Authorization', bearer(buyerAuth.token))
      .send({ targetType: 'SALESPERSON', targetId: seller.id, reason: 'Rude seller' });
    expect(sellerReport.status).toBe(201);
    expect(sellerReport.body.data).toMatchObject({
      targetType: 'SALESPERSON',
      reportedUserId: seller.id,
    });

    const userReport = await api()
      .post(`${API}/reports`)
      .set('Authorization', bearer(otherAuth.token))
      .send({ targetType: 'USER', targetId: buyer.id, reason: 'Suspicious buyer' });
    expect(userReport.status).toBe(201);
    expect(userReport.body.data).toMatchObject({ reportedUserId: buyer.id });

    const orderReport = await api()
      .post(`${API}/reports`)
      .set('Authorization', bearer(buyerAuth.token))
      .send({ targetType: 'ORDER', targetId: order.id, reason: 'Wrong item received' });
    expect(orderReport.status).toBe(201);
    expect(orderReport.body.data).toMatchObject({
      targetType: 'ORDER',
      targetId: order.id,
      orderId: order.id,
      reportedUserId: seller.id,
    });

    const foreignOrder = await api()
      .post(`${API}/reports`)
      .set('Authorization', bearer(otherAuth.token))
      .send({ targetType: 'ORDER', targetId: order.id, reason: 'Not my order' });
    expect(foreignOrder.status).toBe(404);

    const mine = await api()
      .get(`${API}/reports/mine`)
      .set('Authorization', bearer(buyerAuth.token));
    expect(mine.status).toBe(200);
    expect(mine.body.data).toHaveLength(3);
    expect(mine.body.data.every((r) => r.reporterId === buyer.id)).toBe(true);
    expect(mine.body.meta.total).toBe(3);

    const otherMine = await api()
      .get(`${API}/reports/mine`)
      .set('Authorization', bearer(otherAuth.token));
    expect(otherMine.body.data).toHaveLength(1);
    expect(otherMine.body.data[0].targetType).toBe('USER');

    // Admin role is required for the moderation endpoints.
    const sellerAdminList = await api()
      .get(`${API}/admin/reports`)
      .set('Authorization', bearer(sellerAuth.token));
    expect(sellerAdminList.status).toBe(403);

    const admin = await createAdmin();
    const adminAuth = await login(admin.email);
    const openProducts = await api()
      .get(`${API}/admin/reports?status=OPEN&targetType=PRODUCT`)
      .set('Authorization', bearer(adminAuth.token));
    expect(openProducts.status).toBe(200);
    expect(openProducts.body.data).toHaveLength(1);
    expect(openProducts.body.data[0].reporter).toMatchObject({ id: buyer.id });

    const invalidQuery = await api()
      .get(`${API}/admin/reports?status=NOPE`)
      .set('Authorization', bearer(adminAuth.token));
    expect(invalidQuery.status).toBe(422);
  });

  it('lets admins triage and finalize reports with notifications and audit logs', async () => {
    const reporter = await createUser();
    const target = await createUser();
    const admin = await createAdmin();
    const reporterAuth = await login(reporter.email);
    const adminAuth = await login(admin.email);

    const created = await api()
      .post(`${API}/reports`)
      .set('Authorization', bearer(reporterAuth.token))
      .send({ targetType: 'USER', targetId: target.id, reason: 'Harassment in chat' });
    expect(created.status).toBe(201);
    const reportId = created.body.data.id;

    const reviewing = await api()
      .patch(`${API}/admin/reports/${reportId}`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ status: 'REVIEWING' });
    expect(reviewing.status).toBe(200);
    expect(reviewing.body.data).toMatchObject({
      status: 'REVIEWING',
      resolvedById: null,
      resolvedAt: null,
      resolutionNote: null,
    });

    const duplicate = await api()
      .patch(`${API}/admin/reports/${reportId}`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ status: 'REVIEWING' });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.code).toBe('DUPLICATE_REPORT_UPDATE');

    const resolved = await api()
      .patch(`${API}/admin/reports/${reportId}`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ status: 'RESOLVED', resolutionNote: 'Warning issued to the user' });
    expect(resolved.status).toBe(200);
    expect(resolved.body.data.status).toBe('RESOLVED');
    expect(resolved.body.data.resolvedById).toBe(admin.id);
    expect(resolved.body.data.resolvedAt).toBeTruthy();
    expect(resolved.body.data.resolutionNote).toBe('Warning issued to the user');

    const finalized = await api()
      .patch(`${API}/admin/reports/${reportId}`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ status: 'DISMISSED', resolutionNote: 'Changed mind' });
    expect(finalized.status).toBe(409);
    expect(finalized.body.code).toBe('REPORT_FINALIZED');

    const notifs = await prisma.notification.findMany({
      where: { userId: reporter.id, type: 'REPORT_UPDATED' },
    });
    expect(notifs.length).toBeGreaterThanOrEqual(2);
    expect(notifs.some((n) => n.data?.reportId === reportId && n.data?.status === 'RESOLVED')).toBe(true);

    const audit = await prisma.auditLog.findFirst({
      where: { action: 'report.updated', entityId: reportId },
    });
    expect(audit.actorId).toBe(admin.id);

    // Resolved reports no longer block a new report for the same target.
    const again = await api()
      .post(`${API}/reports`)
      .set('Authorization', bearer(reporterAuth.token))
      .send({ targetType: 'USER', targetId: target.id, reason: 'Continuing harassment' });
    expect(again.status).toBe(201);

    const invalidStatus = await api()
      .patch(`${API}/admin/reports/${again.body.data.id}`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ status: 'CLOSED' });
    expect(invalidStatus.status).toBe(422);

    const missing = await api()
      .patch(`${API}/admin/reports/does-not-exist`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ status: 'RESOLVED' });
    expect(missing.status).toBe(404);
  });
});

describe('Admin categories', () => {
  it('manages the category tree with validation, cycle prevention and public visibility rules', async () => {
    const admin = await createAdmin();
    const adminAuth = await login(admin.email);

    const root = await api()
      .post(`${API}/admin/categories`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ name: 'Electronics', description: 'Gadgets', sortOrder: 1 });
    expect(root.status).toBe(201);
    expect(root.body.data.name).toBe('Electronics');
    expect(root.body.data.slug).toMatch(/^electronics/);

    const child = await api()
      .post(`${API}/admin/categories`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ name: 'Phones', slug: 'phones', parentId: root.body.data.id });
    expect(child.status).toBe(201);
    expect(child.body.data.parentId).toBe(root.body.data.id);

    const duplicateSlug = await api()
      .post(`${API}/admin/categories`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ name: 'Another Phones', slug: 'phones' });
    expect(duplicateSlug.status).toBe(409);
    expect(duplicateSlug.body.code).toBe('DUPLICATE_RESOURCE');

    const secondRoot = await api()
      .post(`${API}/admin/categories`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ name: 'Books', slug: 'books' });
    expect(secondRoot.status).toBe(201);

    const slugClash = await api()
      .patch(`${API}/admin/categories/${child.body.data.id}`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ slug: 'books' });
    expect(slugClash.status).toBe(409);
    expect(slugClash.body.code).toBe('SLUG_IN_USE');

    const rename = await api()
      .patch(`${API}/admin/categories/${child.body.data.id}`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ name: 'Smartphones' });
    expect(rename.status).toBe(200);
    expect(rename.body.data.name).toBe('Smartphones');

    const selfParent = await api()
      .patch(`${API}/admin/categories/${root.body.data.id}`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ parentId: root.body.data.id });
    expect(selfParent.status).toBe(400);
    expect(selfParent.body.code).toBe('INVALID_PARENT');

    const missingParent = await api()
      .patch(`${API}/admin/categories/${root.body.data.id}`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ parentId: 'does-not-exist' });
    expect(missingParent.status).toBe(400);
    expect(missingParent.body.code).toBe('INVALID_PARENT');

    const cycle = await api()
      .patch(`${API}/admin/categories/${root.body.data.id}`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ parentId: child.body.data.id });
    expect(cycle.status).toBe(400);
    expect(cycle.body.code).toBe('CATEGORY_CYCLE');

    const emptyUpdate = await api()
      .patch(`${API}/admin/categories/${root.body.data.id}`)
      .set('Authorization', bearer(adminAuth.token))
      .send({});
    expect(emptyUpdate.status).toBe(422);

    // Public tree exposes active categories nested with product counts.
    const seller = await createSalesperson();
    const product = await createProduct({ sellerId: seller.id, categoryId: child.body.data.id });
    const publicTree = await api().get(`${API}/categories`);
    expect(publicTree.status).toBe(200);
    const publicRoot = publicTree.body.data.find((c) => c.id === root.body.data.id);
    expect(publicRoot).toBeTruthy();
    expect(publicRoot.children.map((c) => c.id)).toContain(child.body.data.id);

    const bySlug = await api().get(`${API}/categories/phones`);
    expect(bySlug.status).toBe(200);
    expect(bySlug.body.data.id).toBe(child.body.data.id);

    const adminList = await api()
      .get(`${API}/admin/categories`)
      .set('Authorization', bearer(adminAuth.token));
    expect(adminList.status).toBe(200);
    const listedChild = adminList.body.data.find((c) => c.id === child.body.data.id);
    expect(listedChild.totalProducts).toBe(1);
    expect(listedChild.childrenCount).toBe(0);

    const deleteWithProducts = await api()
      .delete(`${API}/admin/categories/${child.body.data.id}`)
      .set('Authorization', bearer(adminAuth.token));
    expect(deleteWithProducts.status).toBe(409);
    expect(deleteWithProducts.body.code).toBe('CATEGORY_IN_USE');

    const deleteWithChildren = await api()
      .delete(`${API}/admin/categories/${root.body.data.id}`)
      .set('Authorization', bearer(adminAuth.token));
    expect(deleteWithChildren.status).toBe(409);
    expect(deleteWithChildren.body.code).toBe('CATEGORY_HAS_CHILDREN');

    const deleteLeaf = await api()
      .delete(`${API}/admin/categories/${secondRoot.body.data.id}`)
      .set('Authorization', bearer(adminAuth.token));
    expect(deleteLeaf.status).toBe(200);
    expect(deleteLeaf.body.data).toMatchObject({ id: secondRoot.body.data.id, deleted: true });

    const inactive = await api()
      .post(`${API}/admin/categories`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ name: 'Hidden Category', slug: 'hidden-category', isActive: false });
    expect(inactive.status).toBe(201);

    const publicHidden = await api().get(`${API}/categories/hidden-category`);
    expect(publicHidden.status).toBe(404);
    const publicTreeAfter = await api().get(`${API}/categories`);
    expect(publicTreeAfter.body.data.map((c) => c.id)).not.toContain(inactive.body.data.id);
    const adminListAfter = await api()
      .get(`${API}/admin/categories`)
      .set('Authorization', bearer(adminAuth.token));
    expect(adminListAfter.body.data.map((c) => c.id)).toContain(inactive.body.data.id);

    const audit = await api()
      .get(`${API}/admin/audit-logs?entityType=Category&action=category.created`)
      .set('Authorization', bearer(adminAuth.token));
    expect(audit.status).toBe(200);
    expect(audit.body.data.length).toBeGreaterThanOrEqual(4);
    expect(audit.body.data[0].actorId).toBe(admin.id);

    const missingCategory = await api()
      .patch(`${API}/admin/categories/does-not-exist`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ name: 'Nope' });
    expect(missingCategory.status).toBe(404);

    const nonAdmin = await login((await createUser()).email);
    const forbidden = await api()
      .post(`${API}/admin/categories`)
      .set('Authorization', bearer(nonAdmin.token))
      .send({ name: 'Not Allowed' });
    expect(forbidden.status).toBe(403);

    expect(product.id).toBeTruthy();
  });
});

describe('Admin stats, settings, announcements and audit logs', () => {
  it('computes platform statistics', async () => {
    const admin = await createAdmin();
    const adminAuth = await login(admin.email);
    const buyer = await createUser();
    const seller = await createSalesperson();
    const pendingSeller = await createSalesperson({ profileStatus: 'PENDING' });
    const category = await createCategory();
    const product = await createProduct({
      sellerId: seller.id,
      categoryId: category.id,
      price: 1000,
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

    const createdPending = await prisma.salespersonProfile.findFirst({
      where: { userId: pendingSeller.id },
    });

    const res = await api()
      .get(`${API}/admin/stats`)
      .set('Authorization', bearer(adminAuth.token));
    expect(res.status).toBe(200);
    const stats = res.body.data;
    expect(stats.users.total).toBeGreaterThanOrEqual(4);
    expect(stats.users.byRole.ADMIN).toBe(1);
    expect(stats.users.byRole.USER).toBe(1);
    expect(stats.users.byRole.SALESPERSON).toBe(2);
    expect(stats.salespeople.byStatus.PENDING).toBe(1);
    expect(stats.salespeople.pendingApplications).toBe(1);
    expect(stats.products.total).toBe(1);
    expect(stats.products.byStatus.APPROVED).toBe(1);
    expect(stats.orders.total).toBe(1);
    expect(stats.orders.byStatus.DELIVERED).toBe(1);
    expect(stats.revenue).toMatchObject({
      paidOrders: 1,
      productSales: 1000,
      grossRevenue: 1100,
      deliveryFees: 100,
    });
    expect(stats.revenue.commissionEarned).toBeGreaterThan(0);
    expect(stats.revenue.sellerEarnings).toBeGreaterThan(0);
    expect(stats.payments.byStatus.PAID).toBe(1);
    expect(stats.refunds).toMatchObject({ pendingCount: 0, pendingAmount: 0 });
    expect(stats.recentOrders).toHaveLength(1);
    expect(stats.pendingSalespeople).toHaveLength(1);
    expect(stats.pendingSalespeople[0].id).toBe(createdPending.id);

    const nonAdmin = await login(buyer.email);
    const forbidden = await api()
      .get(`${API}/admin/stats`)
      .set('Authorization', bearer(nonAdmin.token));
    expect(forbidden.status).toBe(403);
  });

  it('lists and updates settings with validation, affecting live pricing', async () => {
    const admin = await createAdmin();
    const adminAuth = await login(admin.email);

    const list = await api()
      .get(`${API}/admin/settings`)
      .set('Authorization', bearer(adminAuth.token));
    expect(list.status).toBe(200);
    const keys = list.body.data.map((s) => s.key);
    expect(keys).toEqual(
      expect.arrayContaining([
        'commission_rate',
        'delivery_fee',
        'free_delivery_threshold',
        'return_window_days',
        'platform_name',
        'support_email',
        'maintenance_mode',
      ])
    );
    const deliverySetting = list.body.data.find((s) => s.key === 'delivery_fee');
    expect(deliverySetting.value).toBe(100);
    expect(deliverySetting.defaultValue).toBe(100);

    const updated = await api()
      .patch(`${API}/admin/settings/delivery_fee`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ value: 250, description: 'Updated delivery fee' });
    expect(updated.status).toBe(200);
    expect(updated.body.data).toMatchObject({
      key: 'delivery_fee',
      value: 250,
      description: 'Updated delivery fee',
    });

    const badLow = await api()
      .patch(`${API}/admin/settings/delivery_fee`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ value: -1 });
    expect(badLow.status).toBe(422);
    expect(badLow.body.code).toBe('INVALID_SETTING_VALUE');

    const badRate = await api()
      .patch(`${API}/admin/settings/commission_rate`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ value: 2 });
    expect(badRate.status).toBe(422);

    const badInteger = await api()
      .patch(`${API}/admin/settings/return_window_days`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ value: 1.5 });
    expect(badInteger.status).toBe(422);

    const badEmail = await api()
      .patch(`${API}/admin/settings/support_email`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ value: 'not-an-email' });
    expect(badEmail.status).toBe(422);

    const unknown = await api()
      .patch(`${API}/admin/settings/unknown_setting`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ value: 1 });
    expect(unknown.status).toBe(400);
    expect(unknown.body.code).toBe('UNKNOWN_SETTING');

    const invalidKey = await api()
      .patch(`${API}/admin/settings/BAD KEY`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ value: 1 });
    expect(invalidKey.status).toBe(422);

    const missingValue = await api()
      .patch(`${API}/admin/settings/delivery_fee`)
      .set('Authorization', bearer(adminAuth.token))
      .send({});
    expect(missingValue.status).toBe(422);

    const platformName = await api()
      .patch(`${API}/admin/settings/platform_name`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ value: 'Naya Bazar' });
    expect(platformName.status).toBe(200);
    expect(platformName.body.data.value).toBe('Naya Bazar');

    const boolSetting = await api()
      .patch(`${API}/admin/settings/maintenance_mode`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ value: true });
    expect(boolSetting.status).toBe(200);
    expect(boolSetting.body.data.value).toBe(true);

    // Updated delivery fee affects cart estimates.
    const buyer = await createUser();
    const seller = await createSalesperson();
    const category = await createCategory();
    const product = await createProduct({
      sellerId: seller.id,
      categoryId: category.id,
      price: 1000,
    });
    const buyerAuth = await login(buyer.email);
    await addToCart(buyerAuth.token, product.id, 1);
    const cart = await api()
      .get(`${API}/cart`)
      .set('Authorization', bearer(buyerAuth.token));
    expect(cart.status).toBe(200);
    expect(cart.body.data.summary).toMatchObject({
      subtotal: 1000,
      estimatedDeliveryFee: 250,
      estimatedTotal: 1250,
    });

    const listAfter = await api()
      .get(`${API}/admin/settings`)
      .set('Authorization', bearer(adminAuth.token));
    const updatedDelivery = listAfter.body.data.find((s) => s.key === 'delivery_fee');
    expect(updatedDelivery.value).toBe(250);

    const audit = await api()
      .get(`${API}/admin/audit-logs?action=setting.updated&actorId=${admin.id}`)
      .set('Authorization', bearer(adminAuth.token));
    expect(audit.status).toBe(200);
    expect(audit.body.data.length).toBeGreaterThanOrEqual(3);
    const feeAudit = audit.body.data.find((a) => a.metadata?.key === 'delivery_fee');
    expect(feeAudit).toBeTruthy();
    expect(feeAudit.metadata).toMatchObject({ key: 'delivery_fee', from: 100, to: 250 });
    expect(feeAudit.actor).toMatchObject({ id: admin.id, role: 'ADMIN' });

    const fromFilter = await api()
      .get(`${API}/admin/audit-logs?from=${encodeURIComponent(new Date(Date.now() - 60000).toISOString())}`)
      .set('Authorization', bearer(adminAuth.token));
    expect(fromFilter.status).toBe(200);
    expect(fromFilter.body.data.length).toBeGreaterThanOrEqual(3);

    const badDate = await api()
      .get(`${API}/admin/audit-logs?from=not-a-date`)
      .set('Authorization', bearer(adminAuth.token));
    expect(badDate.status).toBe(422);

    const nonAdmin = await login(buyer.email);
    const forbidden = await api()
      .patch(`${API}/admin/settings/delivery_fee`)
      .set('Authorization', bearer(nonAdmin.token))
      .send({ value: 10 });
    expect(forbidden.status).toBe(403);
  });

  it('broadcasts announcements to active users by audience and validates input', async () => {
    const admin = await createAdmin();
    const adminAuth = await login(admin.email);
    const user1 = await createUser();
    const user2 = await createUser();
    const suspendedUser = await createUser({ status: 'SUSPENDED' });
    const seller = await createSalesperson();
    const suspendedSeller = await createSalesperson({ userStatus: 'SUSPENDED' });

    const badTitle = await api()
      .post(`${API}/admin/announcements`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ title: 'Hi', body: 'This is a sufficiently long body' });
    expect(badTitle.status).toBe(422);

    const badAudience = await api()
      .post(`${API}/admin/announcements`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ title: 'Valid title', body: 'A sufficiently long body', audience: 'EVERYONE' });
    expect(badAudience.status).toBe(422);

    const all = await api()
      .post(`${API}/admin/announcements`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ title: 'Welcome', body: 'Welcome to the marketplace', audience: 'ALL' });
    expect(all.status).toBe(201);
    expect(all.body.data).toMatchObject({ sent: 4, audience: 'ALL', title: 'Welcome' });

    const allNotifs = await prisma.notification.findMany({
      where: { type: 'ADMIN_ANNOUNCEMENT', title: 'Welcome' },
    });
    expect(allNotifs).toHaveLength(4);
    expect(allNotifs.map((n) => n.userId)).not.toContain(suspendedUser.id);
    expect(allNotifs.map((n) => n.userId)).not.toContain(suspendedSeller.id);
    expect(allNotifs.map((n) => n.userId)).toEqual(
      expect.arrayContaining([admin.id, user1.id, user2.id, seller.id])
    );

    const usersOnly = await api()
      .post(`${API}/admin/announcements`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ title: 'Customer update', body: 'New features for customers', audience: 'USER' });
    expect(usersOnly.status).toBe(201);
    expect(usersOnly.body.data.sent).toBe(2);
    const userNotifs = await prisma.notification.findMany({
      where: { type: 'ADMIN_ANNOUNCEMENT', title: 'Customer update' },
    });
    expect(userNotifs.map((n) => n.userId).sort()).toEqual([user1.id, user2.id].sort());

    const sellersOnly = await api()
      .post(`${API}/admin/announcements`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ title: 'Seller update', body: 'New seller policies', audience: 'SALESPERSON' });
    expect(sellersOnly.status).toBe(201);
    expect(sellersOnly.body.data.sent).toBe(1);
    const sellerNotifs = await prisma.notification.findMany({
      where: { type: 'ADMIN_ANNOUNCEMENT', title: 'Seller update' },
    });
    expect(sellerNotifs.map((n) => n.userId)).toEqual([seller.id]);

    // Audience recipients see notifications through the API.
    const userAuth = await login(user1.email);
    const inbox = await api()
      .get(`${API}/notifications?limit=10`)
      .set('Authorization', bearer(userAuth.token));
    expect(inbox.status).toBe(200);
    const titles = inbox.body.data.map((n) => n.title);
    expect(titles).toEqual(expect.arrayContaining(['Welcome', 'Customer update']));

    const audit = await api()
      .get(`${API}/admin/audit-logs?action=announcement.sent`)
      .set('Authorization', bearer(adminAuth.token));
    expect(audit.status).toBe(200);
    expect(audit.body.data).toHaveLength(3);
    expect(audit.body.data.map((a) => a.metadata.title).sort()).toEqual(
      ['Seller update', 'Customer update', 'Welcome'].sort()
    );

    const nonAdmin = await login(user2.email);
    const forbidden = await api()
      .post(`${API}/admin/announcements`)
      .set('Authorization', bearer(nonAdmin.token))
      .send({ title: 'Hacked', body: 'Should not be allowed' });
    expect(forbidden.status).toBe(403);
  });
});

void uid;
void expectOk;
