import crypto from 'node:crypto';
import request from 'supertest';
import { createApp } from '../src/app.js';
import prisma from '../src/config/prisma.js';
import { hashPassword } from '../src/utils/password.js';

export { prisma };
export const API = '/api/v1';
export const app = createApp();

export function api() {
  return request(app);
}

export function uid() {
  return crypto.randomUUID().slice(0, 8);
}

export function bearer(token) {
  return `Bearer ${token}`;
}

export const DEFAULT_PASSWORD = 'Password@123';

export async function createUser(overrides = {}) {
  const id = uid();
  const {
    email = `user-${id}@test.local`,
    password = DEFAULT_PASSWORD,
    fullName = 'Test User',
    role = 'USER',
    status = 'ACTIVE',
    phone = null,
    avatarUrl = null,
    cart = true,
    wishlist = true,
  } = overrides;

  const passwordHash = await hashPassword(password);
  return prisma.user.create({
    data: {
      email,
      passwordHash,
      fullName,
      role,
      status,
      phone,
      avatarUrl,
      ...(cart ? { cart: { create: {} } } : {}),
      ...(wishlist ? { wishlist: { create: {} } } : {}),
    },
  });
}

export async function createAdmin(overrides = {}) {
  return createUser({
    fullName: 'Test Admin',
    role: 'ADMIN',
    email: `admin-${uid()}@test.local`,
    ...overrides,
  });
}

export async function createSalesperson(overrides = {}) {
  const id = uid();
  const {
    email = `seller-${id}@test.local`,
    password = DEFAULT_PASSWORD,
    fullName = 'Test Seller',
    userStatus = 'ACTIVE',
    profileStatus = 'APPROVED',
    businessName = 'Test Seller Store',
    businessAddress = 'New Road',
    city = 'Kathmandu',
    phone = '+9779800000001',
    approvedById = null,
    commissionRate = null,
  } = overrides;

  const passwordHash = await hashPassword(password);
  const user = await prisma.user.create({
    data: {
      email,
      passwordHash,
      fullName,
      phone,
      role: 'SALESPERSON',
      status: userStatus,
      cart: { create: {} },
      wishlist: { create: {} },
      salespersonProfile: {
        create: {
          businessName,
          description: 'A test store',
          businessAddress,
          city,
          phone,
          verificationDocuments: ['https://example.com/verification.pdf'],
          status: profileStatus,
          approvedById,
          approvedAt: profileStatus === 'APPROVED' ? new Date() : null,
          commissionRate,
        },
      },
    },
    include: { salespersonProfile: true },
  });
  return user;
}

export async function login(email, password = DEFAULT_PASSWORD) {
  const res = await api().post(`${API}/auth/login`).send({ email, password });
  if (res.status !== 200) {
    throw new Error(`Login failed for ${email}: ${res.status} ${JSON.stringify(res.body)}`);
  }
  return {
    token: res.body.data.accessToken,
    refreshToken: res.body.data.refreshToken,
    user: res.body.data.user,
    res,
  };
}

export async function loginAs(user, password = DEFAULT_PASSWORD) {
  return login(user.email, password);
}

export async function createCategory(overrides = {}) {
  const id = uid();
  const { name = `Category ${id}`, slug = `category-${id}`, ...rest } = overrides;
  return prisma.category.create({
    data: {
      name,
      slug,
      isActive: true,
      ...rest,
    },
  });
}

export async function createProduct({ sellerId, categoryId, ...overrides } = {}) {
  const id = uid();
  const status = overrides.status ?? 'APPROVED';
  const images = overrides.images ?? ['https://example.com/test-image.jpg'];
  return prisma.product.create({
    data: {
      sellerId,
      categoryId,
      title: overrides.title ?? `Test Product ${id}`,
      slug: overrides.slug ?? `test-product-${id}`,
      description: overrides.description ?? `A complete test product description (${id}).`,
      brand: overrides.brand ?? null,
      model: overrides.model ?? null,
      condition: overrides.condition ?? 'GOOD',
      price: overrides.price ?? 1000,
      originalPrice: overrides.originalPrice ?? null,
      negotiable: overrides.negotiable ?? false,
      location: overrides.location ?? 'Kathmandu',
      stock: overrides.stock ?? 5,
      availability: overrides.availability ?? true,
      status,
      isHidden: overrides.isHidden ?? false,
      viewsCount: overrides.viewsCount ?? 0,
      soldCount: overrides.soldCount ?? 0,
      wishlistCount: overrides.wishlistCount ?? 0,
      ratingAvg: overrides.ratingAvg ?? 0,
      reviewCount: overrides.reviewCount ?? 0,
      deletedAt: overrides.deletedAt ?? null,
      approvedAt: overrides.approvedAt ?? (status === 'APPROVED' ? new Date() : null),
      approvedById: overrides.approvedById ?? null,
      images: {
        create: images.map((image, index) =>
          typeof image === 'string'
            ? { url: image, sortOrder: index, isPrimary: index === 0 }
            : { sortOrder: index, isPrimary: index === 0, ...image }
        ),
      },
      ...(overrides.specifications
        ? { specifications: { create: overrides.specifications } }
        : {}),
    },
    include: { images: true, specifications: true },
  });
}

export async function createAddress(userId, overrides = {}) {
  return prisma.address.create({
    data: {
      userId,
      label: 'Home',
      fullName: 'Test Buyer',
      phone: '+9779811111111',
      line1: 'Baneshwor Height',
      line2: null,
      city: 'Kathmandu',
      state: 'Bagmati',
      postalCode: null,
      country: 'Nepal',
      isDefault: true,
      ...overrides,
    },
  });
}

export async function addToCart(token, productId, quantity = 1) {
  return api()
    .post(`${API}/cart/items`)
    .set('Authorization', bearer(token))
    .send({ productId, quantity });
}

export async function addAddress(token, overrides = {}) {
  return api()
    .post(`${API}/users/me/addresses`)
    .set('Authorization', bearer(token))
    .send({
      fullName: 'Test Buyer',
      phone: '+9779811111111',
      line1: 'Baneshwor Height',
      city: 'Kathmandu',
      country: 'Nepal',
      ...overrides,
    });
}

export async function placeCodOrder({ buyerToken, addressId, productId, quantity = 1, notes }) {
  const added = await addToCart(buyerToken, productId, quantity);
  if (added.status !== 200) {
    throw new Error(`Add to cart failed: ${added.status} ${JSON.stringify(added.body)}`);
  }
  const res = await api()
    .post(`${API}/cart/checkout`)
    .set('Authorization', bearer(buyerToken))
    .send({ addressId, paymentMethod: 'COD', notes });
  if (res.status !== 201) {
    throw new Error(`Checkout failed: ${res.status} ${JSON.stringify(res.body)}`);
  }
  return res.body.data.orders[0];
}

export async function transitionAsSeller(sellerToken, orderId, status, note) {
  const res = await api()
    .patch(`${API}/seller/orders/${orderId}/status`)
    .set('Authorization', bearer(sellerToken))
    .send({ status, ...(note ? { note } : {}) });
  if (res.status !== 200) {
    throw new Error(`Seller transition to ${status} failed: ${res.status} ${JSON.stringify(res.body)}`);
  }
  return res.body.data;
}

/** Moves a COD order from PENDING all the way to DELIVERED via the seller. */
export async function deliverAsSeller(sellerToken, orderId) {
  for (const status of [
    'CONFIRMED',
    'PROCESSING',
    'READY_FOR_SHIPMENT',
    'SHIPPED',
    'OUT_FOR_DELIVERY',
    'DELIVERED',
  ]) {
    await transitionAsSeller(sellerToken, orderId, status);
  }
  return prisma.order.findUnique({ where: { id: orderId } });
}

export function signWebhookBody(rawBody, secret) {
  return crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
}
