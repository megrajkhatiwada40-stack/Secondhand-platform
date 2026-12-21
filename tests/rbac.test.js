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
  DEFAULT_PASSWORD,
} from './helpers.js';

describe('Role-based access control', () => {
  it('enforces authentication and roles on admin, seller and customer routes', async () => {
    const admin = await createAdmin();
    const customer = await createUser();
    const seller = await createSalesperson();

    const [adminAuth, customerAuth, sellerAuth] = await Promise.all([
      login(admin.email),
      login(customer.email),
      login(seller.email),
    ]);

    const noAuth = await api().get(`${API}/admin/users`);
    expect(noAuth.status).toBe(401);

    for (const token of [customerAuth.token, sellerAuth.token]) {
      const res = await api().get(`${API}/admin/users`).set('Authorization', bearer(token));
      expect(res.status).toBe(403);
      expect(res.body.code).toBe('INSUFFICIENT_ROLE');
    }

    const adminRes = await api()
      .get(`${API}/admin/users`)
      .set('Authorization', bearer(adminAuth.token));
    expect(adminRes.status).toBe(200);
    expect(adminRes.body.data.length).toBe(3);

    // Customer-only endpoints
    for (const token of [adminAuth.token, sellerAuth.token]) {
      const cart = await api().get(`${API}/cart`).set('Authorization', bearer(token));
      expect(cart.status).toBe(403);
      expect(cart.body.code).toBe('INSUFFICIENT_ROLE');

      const wishlist = await api().get(`${API}/wishlist`).set('Authorization', bearer(token));
      expect(wishlist.status).toBe(403);

      const orders = await api().get(`${API}/orders`).set('Authorization', bearer(token));
      expect(orders.status).toBe(403);
    }

    const customerCart = await api()
      .get(`${API}/cart`)
      .set('Authorization', bearer(customerAuth.token));
    expect(customerCart.status).toBe(200);

    // Seller-only endpoints
    for (const token of [adminAuth.token, customerAuth.token]) {
      const sellerProducts = await api()
        .get(`${API}/seller/products`)
        .set('Authorization', bearer(token));
      expect(sellerProducts.status).toBe(403);
      expect(sellerProducts.body.code).toBe('INSUFFICIENT_ROLE');
    }
  });

  it('lets the public browse products and categories without authentication', async () => {
    const seller = await createSalesperson();
    const category = await createCategory({ name: 'Cameras', slug: `cameras-${uid()}` });
    await createProduct({ sellerId: seller.id, categoryId: category.id, title: 'Vintage Film Camera' });

    const categories = await api().get(`${API}/categories`);
    expect(categories.status).toBe(200);
    expect(categories.body.data.length).toBe(1);

    const products = await api().get(`${API}/products`);
    expect(products.status).toBe(200);
    expect(products.body.data.length).toBe(1);
    expect(products.body.data[0].title).toBe('Vintage Film Camera');

    const detail = await api().get(`${API}/products/${products.body.data[0].id}`);
    expect(detail.status).toBe(200);
    expect(detail.body.data.viewsCount).toBe(1);
  });

  it('runs the salesperson approval workflow and blocks unapproved sellers from selling', async () => {
    const admin = await createAdmin();
    const adminAuth = await login(admin.email);

    const email = `approval-${uid()}@test.local`;
    const registered = await api().post(`${API}/auth/register/salesperson`).send({
      email,
      password: DEFAULT_PASSWORD,
      fullName: 'Pending Seller',
      phone: '+9779812345678',
      businessName: 'Pending Seller Store',
      businessAddress: 'Street 5, Lalitpur',
      city: 'Lalitpur',
      verificationDocuments: ['https://example.com/doc.png'],
    });
    expect(registered.status).toBe(201);
    const profileId = registered.body.data.salespersonProfile.id;

    const sellerAuth = await login(email, DEFAULT_PASSWORD);

    const profile = await api()
      .get(`${API}/seller/profile`)
      .set('Authorization', bearer(sellerAuth.token));
    expect(profile.status).toBe(200);
    expect(profile.body.data.status).toBe('PENDING');

    for (const path of ['/seller/products', '/seller/orders']) {
      const blocked = await api()
        .get(`${API}${path}`)
        .set('Authorization', bearer(sellerAuth.token));
      expect(blocked.status).toBe(403);
      expect(blocked.body.code).toBe('SALESPERSON_NOT_APPROVED');
    }

    const dashboard = await api()
      .get(`${API}/seller/dashboard`)
      .set('Authorization', bearer(sellerAuth.token));
    expect(dashboard.status).toBe(200);
    expect(dashboard.body.data.profile.status).toBe('PENDING');
    expect(dashboard.body.data.recentOrders).toEqual([]);

    const earnings = await api()
      .get(`${API}/seller/earnings`)
      .set('Authorization', bearer(sellerAuth.token));
    expect(earnings.status).toBe(200);
    expect(earnings.body.data.summary).toMatchObject({
      deliveredOrders: 0,
      deliveredSales: 0,
      netEarnings: 0,
      pendingEarnings: 0,
    });
    expect(earnings.body.data.transactions).toEqual([]);

    const listPending = await api()
      .get(`${API}/admin/salespeople?status=PENDING`)
      .set('Authorization', bearer(adminAuth.token));
    expect(listPending.status).toBe(200);
    expect(listPending.body.data.map((p) => p.id)).toContain(profileId);

    const approved = await api()
      .patch(`${API}/admin/salespeople/${profileId}/approve`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ commissionRate: 0.08 });
    expect(approved.status).toBe(200);
    expect(approved.body.data.status).toBe('APPROVED');
    expect(Number(approved.body.data.commissionRate)).toBeCloseTo(0.08);
    expect(approved.body.data.approvedById).toBe(admin.id);

    const nowAllowed = await api()
      .get(`${API}/seller/products`)
      .set('Authorization', bearer(sellerAuth.token));
    expect(nowAllowed.status).toBe(200);

    const notifications = await api()
      .get(`${API}/notifications`)
      .set('Authorization', bearer(sellerAuth.token));
    expect(notifications.status).toBe(200);
    expect(notifications.body.data.some((n) => n.type === 'ACCOUNT_APPROVED')).toBe(true);

    const approveAgain = await api()
      .patch(`${API}/admin/salespeople/${profileId}/approve`)
      .set('Authorization', bearer(adminAuth.token));
    expect(approveAgain.status).toBe(409);
    expect(approveAgain.body.code).toBe('ALREADY_APPROVED');
  });

  it('rejects a salesperson application, allows resubmission and re-approval', async () => {
    const admin = await createAdmin();
    const adminAuth = await login(admin.email);
    const seller = await createSalesperson({ profileStatus: 'PENDING' });
    const sellerAuth = await login(seller.email);
    const profileId = seller.salespersonProfile.id;

    const rejected = await api()
      .patch(`${API}/admin/salespeople/${profileId}/reject`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ reason: 'Verification document is unreadable' });
    expect(rejected.status).toBe(200);
    expect(rejected.body.data.status).toBe('REJECTED');
    expect(rejected.body.data.rejectionReason).toBe('Verification document is unreadable');

    const rejectTwice = await api()
      .patch(`${API}/admin/salespeople/${profileId}/reject`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ reason: 'Duplicate rejection' });
    expect(rejectTwice.status).toBe(409);
    expect(rejectTwice.body.code).toBe('INVALID_SALESPERSON_STATE');

    // A rejected application must be resubmitted before it can be approved.
    const approveRejected = await api()
      .patch(`${API}/admin/salespeople/${profileId}/approve`)
      .set('Authorization', bearer(adminAuth.token));
    expect(approveRejected.status).toBe(409);
    expect(approveRejected.body.code).toBe('INVALID_SALESPERSON_STATE');

    const resubmissible = await api()
      .patch(`${API}/seller/profile`)
      .set('Authorization', bearer(sellerAuth.token))
      .send({ verificationDocuments: ['https://example.com/clear-doc.png'] });
    expect(resubmissible.status).toBe(200);

    const submitted = await api()
      .post(`${API}/seller/profile/submit`)
      .set('Authorization', bearer(sellerAuth.token));
    expect(submitted.status).toBe(200);
    expect(submitted.body.data.status).toBe('PENDING');

    const approved = await api()
      .patch(`${API}/admin/salespeople/${profileId}/approve`)
      .set('Authorization', bearer(adminAuth.token));
    expect(approved.status).toBe(200);
    expect(approved.body.data.status).toBe('APPROVED');
  });

  it('suspends and reactivates a salesperson together with their user account and listings', async () => {
    const admin = await createAdmin();
    const adminAuth = await login(admin.email);
    const seller = await createSalesperson();
    const sellerAuth = await login(seller.email);
    const category = await createCategory();
    const product = await createProduct({ sellerId: seller.id, categoryId: category.id });
    const profileId = seller.salespersonProfile.id;

    const visibleBefore = await api().get(`${API}/products/${product.id}`);
    expect(visibleBefore.status).toBe(200);

    const suspended = await api()
      .patch(`${API}/admin/salespeople/${profileId}/suspend`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ reason: 'Repeated policy violations' });
    expect(suspended.status).toBe(200);
    expect(suspended.body.data.status).toBe('SUSPENDED');

    const userRow = await prisma.user.findUnique({ where: { id: seller.id } });
    expect(userRow.status).toBe('SUSPENDED');

    const requestWithOldToken = await api()
      .get(`${API}/seller/profile`)
      .set('Authorization', bearer(sellerAuth.token));
    expect(requestWithOldToken.status).toBe(403);
    expect(requestWithOldToken.body.code).toBe('ACCOUNT_SUSPENDED');

    const loginBlocked = await api()
      .post(`${API}/auth/login`)
      .send({ email: seller.email, password: DEFAULT_PASSWORD });
    expect(loginBlocked.status).toBe(403);

    const visibleAfter = await api().get(`${API}/products/${product.id}`);
    expect(visibleAfter.status).toBe(404);

    const publicList = await api().get(`${API}/products`);
    expect(publicList.body.data).toHaveLength(0);

    const suspendAgain = await api()
      .patch(`${API}/admin/salespeople/${profileId}/suspend`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ reason: 'Again' });
    expect(suspendAgain.status).toBe(409);

    const reactivated = await api()
      .patch(`${API}/admin/salespeople/${profileId}/reactivate`)
      .set('Authorization', bearer(adminAuth.token));
    expect(reactivated.status).toBe(200);
    expect(reactivated.body.data.status).toBe('APPROVED');

    const oldTokenAfterReactivation = await api()
      .get(`${API}/seller/profile`)
      .set('Authorization', bearer(sellerAuth.token));
    expect(oldTokenAfterReactivation.status).toBe(401);
    expect(oldTokenAfterReactivation.body.code).toBe('TOKEN_REVOKED');

    const relogin = await login(seller.email);

    const visibleRestored = await api().get(`${API}/products/${product.id}`);
    expect(visibleRestored.status).toBe(200);
    expect(relogin.token).toBeTruthy();
  });

  it('lets an admin suspend and reactivate a regular user, but not admins or themselves', async () => {
    const admin = await createAdmin();
    const otherAdmin = await createAdmin();
    const adminAuth = await login(admin.email);
    const customer = await createUser();
    const customerAuth = await login(customer.email);

    const self = await api()
      .patch(`${API}/admin/users/${admin.id}/status`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ status: 'SUSPENDED', reason: 'Testing' });
    expect(self.status).toBe(400);
    expect(self.body.code).toBe('CANNOT_MODIFY_SELF');

    const otherAdminRes = await api()
      .patch(`${API}/admin/users/${otherAdmin.id}/status`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ status: 'SUSPENDED' });
    expect(otherAdminRes.status).toBe(403);
    expect(otherAdminRes.body.code).toBe('CANNOT_MODIFY_ADMIN');

    const suspend = await api()
      .patch(`${API}/admin/users/${customer.id}/status`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ status: 'SUSPENDED', reason: 'Spam' });
    expect(suspend.status).toBe(200);
    expect(suspend.body.data.status).toBe('SUSPENDED');

    const customerMe = await api()
      .get(`${API}/auth/me`)
      .set('Authorization', bearer(customerAuth.token));
    expect(customerMe.status).toBe(403);
    expect(customerMe.body.code).toBe('ACCOUNT_SUSPENDED');

    const customerRefresh = await api()
      .post(`${API}/auth/refresh`)
      .send({ refreshToken: customerAuth.refreshToken });
    expect(customerRefresh.status).toBe(401);

    const suspendAgain = await api()
      .patch(`${API}/admin/users/${customer.id}/status`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ status: 'SUSPENDED' });
    expect(suspendAgain.status).toBe(409);
    expect(suspendAgain.body.code).toBe('DUPLICATE_STATUS_UPDATE');

    const reactivate = await api()
      .patch(`${API}/admin/users/${customer.id}/status`)
      .set('Authorization', bearer(adminAuth.token))
      .send({ status: 'ACTIVE' });
    expect(reactivate.status).toBe(200);
    expect(reactivate.body.data.status).toBe('ACTIVE');

    const loginAgain = await login(customer.email);
    expect(loginAgain.token).toBeTruthy();

    const list = await api()
      .get(`${API}/admin/users?role=USER&status=ACTIVE`)
      .set('Authorization', bearer(adminAuth.token));
    expect(list.status).toBe(200);
    expect(list.body.data.every((u) => u.role === 'USER' && u.status === 'ACTIVE')).toBe(true);

    const detail = await api()
      .get(`${API}/admin/users/${customer.id}`)
      .set('Authorization', bearer(adminAuth.token));
    expect(detail.status).toBe(200);
    expect(detail.body.data.email).toBe(customer.email);

    const missing = await api()
      .get(`${API}/admin/users/does-not-exist`)
      .set('Authorization', bearer(adminAuth.token));
    expect(missing.status).toBe(404);
  });
});
