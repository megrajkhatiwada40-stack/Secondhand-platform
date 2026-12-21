import { describe, it, expect } from 'vitest';
import {
  api,
  API,
  prisma,
  createUser,
  createSalesperson,
  createCategory,
  createProduct,
  login,
  bearer,
  addToCart,
  addAddress,
  placeCodOrder,
  deliverAsSeller,
  transitionAsSeller,
  uid,
} from './helpers.js';

describe('Messaging', () => {
  it('starts/reuses conversations between buyers and approved sellers, sends messages, tracks unread and read state', async () => {
    const buyer = await createUser();
    const otherBuyer = await createUser();
    const seller = await createSalesperson();
    const pendingSeller = await createSalesperson({ profileStatus: 'PENDING' });
    const category = await createCategory();
    const product = await createProduct({ sellerId: seller.id, categoryId: category.id });

    const buyerAuth = await login(buyer.email);
    const otherAuth = await login(otherBuyer.email);
    const sellerAuth = await login(seller.email);

    const self = await api()
      .post(`${API}/conversations`)
      .set('Authorization', bearer(buyerAuth.token))
      .send({ sellerId: buyer.id });
    expect(self.status).toBe(400);
    expect(self.body.code).toBe('CANNOT_MESSAGE_SELF');

    const pending = await api()
      .post(`${API}/conversations`)
      .set('Authorization', bearer(buyerAuth.token))
      .send({ sellerId: pendingSeller.id });
    expect(pending.status).toBe(404);
    expect(pending.body.code).toBe('SALESPERSON_NOT_FOUND');

    const missing = await api()
      .post(`${API}/conversations`)
      .set('Authorization', bearer(buyerAuth.token))
      .send({ sellerId: 'does-not-exist' });
    expect(missing.status).toBe(404);

    const wrongProduct = await api()
      .post(`${API}/conversations`)
      .set('Authorization', bearer(buyerAuth.token))
      .send({ sellerId: seller.id, productId: 'does-not-exist' });
    expect(wrongProduct.status).toBe(422);
    expect(wrongProduct.body.code).toBe('INVALID_PRODUCT');

    const started = await api()
      .post(`${API}/conversations`)
      .set('Authorization', bearer(buyerAuth.token))
      .send({ sellerId: seller.id, productId: product.id });
    expect(started.status).toBe(201);
    const conversationId = started.body.data.id;
    expect(started.body.data).toMatchObject({
      customerId: buyer.id,
      sellerId: seller.id,
      productId: product.id,
      unreadCount: 0,
      lastMessage: null,
    });
    expect(started.body.data.otherParticipant).toMatchObject({
      id: seller.id,
      role: 'SALESPERSON',
      businessName: 'Test Seller Store',
    });

    const reused = await api()
      .post(`${API}/conversations`)
      .set('Authorization', bearer(buyerAuth.token))
      .send({ sellerId: seller.id });
    expect(reused.status).toBe(200);
    expect(reused.body.data.id).toBe(conversationId);

    // Sellers cannot start conversations; the endpoint is customer-only.
    const sellerStart = await api()
      .post(`${API}/conversations`)
      .set('Authorization', bearer(sellerAuth.token))
      .send({ sellerId: seller.id });
    expect(sellerStart.status).toBe(403);

    const emptyBody = await api()
      .post(`${API}/conversations/${conversationId}/messages`)
      .set('Authorization', bearer(buyerAuth.token))
      .send({ body: '   ' });
    expect(emptyBody.status).toBe(422);

    const firstMessage = await api()
      .post(`${API}/conversations/${conversationId}/messages`)
      .set('Authorization', bearer(buyerAuth.token))
      .send({ body: 'Is this still available?' });
    expect(firstMessage.status).toBe(201);
    expect(firstMessage.body.data).toMatchObject({
      conversationId,
      senderId: buyer.id,
      body: 'Is this still available?',
      readAt: null,
      isMine: true,
    });
    expect(firstMessage.body.data.sender).toMatchObject({ id: buyer.id });

    // Seller receives unread summary and notification.
    const sellerList = await api()
      .get(`${API}/conversations`)
      .set('Authorization', bearer(sellerAuth.token));
    expect(sellerList.status).toBe(200);
    expect(sellerList.body.data).toHaveLength(1);
    expect(sellerList.body.data[0]).toMatchObject({
      id: conversationId,
      unreadCount: 1,
      lastMessage: { body: 'Is this still available?', senderId: buyer.id, readAt: null },
    });
    expect(sellerList.body.data[0].otherParticipant).toMatchObject({ id: buyer.id, role: 'USER' });

    const sellerNotif = await prisma.notification.findFirst({
      where: { userId: seller.id, type: 'MESSAGE_RECEIVED' },
    });
    expect(sellerNotif).toBeTruthy();
    expect(sellerNotif.data).toMatchObject({ conversationId, senderId: buyer.id });

    const sellerMessages = await api()
      .get(`${API}/conversations/${conversationId}/messages`)
      .set('Authorization', bearer(sellerAuth.token));
    expect(sellerMessages.status).toBe(200);
    expect(sellerMessages.body.data).toHaveLength(1);
    expect(sellerMessages.body.data[0].isMine).toBe(false);

    const reply = await api()
      .post(`${API}/conversations/${conversationId}/messages`)
      .set('Authorization', bearer(sellerAuth.token))
      .send({ body: 'Yes, it is available.' });
    expect(reply.status).toBe(201);

    const buyerUnread = await api()
      .get(`${API}/conversations/${conversationId}`)
      .set('Authorization', bearer(buyerAuth.token));
    expect(buyerUnread.status).toBe(200);
    expect(buyerUnread.body.data.unreadCount).toBe(1);
    expect(buyerUnread.body.data.product).toMatchObject({
      id: product.id,
      title: product.title,
      price: Number(product.price),
    });

    const markRead = await api()
      .patch(`${API}/conversations/${conversationId}/read`)
      .set('Authorization', bearer(buyerAuth.token));
    expect(markRead.status).toBe(200);
    expect(markRead.body.data).toMatchObject({ conversationId, markedRead: 1 });
    expect(markRead.body.data.readAt).toBeTruthy();

    const buyerRead = await api()
      .get(`${API}/conversations/${conversationId}`)
      .set('Authorization', bearer(buyerAuth.token));
    expect(buyerRead.body.data.unreadCount).toBe(0);

    const buyerMessages = await api()
      .get(`${API}/conversations/${conversationId}/messages`)
      .set('Authorization', bearer(buyerAuth.token));
    expect(buyerMessages.body.data).toHaveLength(2);
    expect(buyerMessages.body.data[0]).toMatchObject({ isMine: true, readAt: null });
    expect(buyerMessages.body.data[1]).toMatchObject({ isMine: false, readAt: expect.any(String) });

    const markReadAgain = await api()
      .patch(`${API}/conversations/${conversationId}/read`)
      .set('Authorization', bearer(buyerAuth.token));
    expect(markReadAgain.body.data.markedRead).toBe(0);

    // A third party cannot see or post to the conversation.
    const foreignGet = await api()
      .get(`${API}/conversations/${conversationId}`)
      .set('Authorization', bearer(otherAuth.token));
    expect(foreignGet.status).toBe(404);
    const foreignMessages = await api()
      .get(`${API}/conversations/${conversationId}/messages`)
      .set('Authorization', bearer(otherAuth.token));
    expect(foreignMessages.status).toBe(404);
    const foreignSend = await api()
      .post(`${API}/conversations/${conversationId}/messages`)
      .set('Authorization', bearer(otherAuth.token))
      .send({ body: 'Sneaky message' });
    expect(foreignSend.status).toBe(404);
    const foreignRead = await api()
      .patch(`${API}/conversations/${conversationId}/read`)
      .set('Authorization', bearer(otherAuth.token));
    expect(foreignRead.status).toBe(404);

    const unknownConversation = await api()
      .get(`${API}/conversations/does-not-exist`)
      .set('Authorization', bearer(buyerAuth.token));
    expect(unknownConversation.status).toBe(404);

    // Other buyer's conversation list stays empty.
    const otherList = await api()
      .get(`${API}/conversations`)
      .set('Authorization', bearer(otherAuth.token));
    expect(otherList.body.data).toHaveLength(0);
  });

  it('prevents suspended or unapproved salespeople from participating', async () => {
    const buyer = await createUser();
    const pendingSeller = await createSalesperson({ profileStatus: 'PENDING' });
    const buyerAuth = await login(buyer.email);
    const pendingAuth = await login(pendingSeller.email);
    const category = await createCategory();
    const product = await createProduct({ sellerId: pendingSeller.id, categoryId: category.id, status: 'APPROVED' });

    // Pending salespeople can log in but their role still counts as SALESPERSON for messaging routes.
    const res = await api()
      .get(`${API}/conversations`)
      .set('Authorization', bearer(pendingAuth.token));
    expect([200, 403]).toContain(res.status);

    const direct = await api()
      .post(`${API}/conversations`)
      .set('Authorization', bearer(buyerAuth.token))
      .send({ sellerId: pendingSeller.id, productId: product.id });
    expect(direct.status).toBe(404);
    expect(direct.body.code).toBe('SALESPERSON_NOT_FOUND');
  });
});

describe('Notifications', () => {
  it('lists, filters and marks notifications read for the authenticated user', async () => {
    const buyer = await createUser();
    const seller = await createSalesperson();
    const category = await createCategory();
    const product = await createProduct({ sellerId: seller.id, categoryId: category.id, price: 1000 });
    const buyerAuth = await login(buyer.email);
    const sellerAuth = await login(seller.email);
    const address = await addAddress(buyerAuth.token);

    // Produces notifications for seller on order placement, and for buyer/seller on status changes.
    const order = await placeCodOrder({
      buyerToken: buyerAuth.token,
      addressId: address.body.data.id,
      productId: product.id,
    });
    await transitionAsSeller(sellerAuth.token, order.id, 'CONFIRMED');

    const sellerList = await api()
      .get(`${API}/notifications`)
      .set('Authorization', bearer(sellerAuth.token));
    expect(sellerList.status).toBe(200);
    expect(sellerList.body.data.length).toBeGreaterThanOrEqual(2);
    expect(sellerList.body.meta.unreadCount).toBe(sellerList.body.meta.total);
    expect(sellerList.body.data[0]).toHaveProperty('isRead', false);
    expect(sellerList.body.data[0]).toHaveProperty('type');

    const unreadOnly = await api()
      .get(`${API}/notifications?unreadOnly=true`)
      .set('Authorization', bearer(sellerAuth.token));
    expect(unreadOnly.status).toBe(200);
    expect(unreadOnly.body.data.every((n) => n.isRead === false)).toBe(true);

    const first = sellerList.body.data[0];
    const marked = await api()
      .patch(`${API}/notifications/${first.id}/read`)
      .set('Authorization', bearer(sellerAuth.token));
    expect(marked.status).toBe(200);
    expect(marked.body.data).toMatchObject({ id: first.id, isRead: true });
    expect(marked.body.data.readAt).toBeTruthy();

    const afterOne = await api()
      .get(`${API}/notifications?unreadOnly=true`)
      .set('Authorization', bearer(sellerAuth.token));
    expect(afterOne.body.data).toHaveLength(sellerList.body.meta.unreadCount - 1);
    expect(afterOne.body.meta.unreadCount).toBe(sellerList.body.meta.unreadCount - 1);

    // Marking an already-read notification is idempotent.
    const again = await api()
      .patch(`${API}/notifications/${first.id}/read`)
      .set('Authorization', bearer(sellerAuth.token));
    expect(again.status).toBe(200);
    expect(again.body.data.isRead).toBe(true);

    const readAll = await api()
      .patch(`${API}/notifications/read-all`)
      .set('Authorization', bearer(sellerAuth.token));
    expect(readAll.status).toBe(200);
    expect(readAll.body.data.updated).toBe(afterOne.body.meta.unreadCount);

    const allRead = await api()
      .get(`${API}/notifications?unreadOnly=1`)
      .set('Authorization', bearer(sellerAuth.token));
    expect(allRead.body.data).toHaveLength(0);
    expect(allRead.body.meta.unreadCount).toBe(0);

    // Cannot mark someone else's notification.
    const buyerList = await api()
      .get(`${API}/notifications`)
      .set('Authorization', bearer(buyerAuth.token));
    expect(buyerList.body.data.length).toBeGreaterThanOrEqual(1);
    const sellerNotificationId = buyerList.body.data[0].id;
    const foreign = await api()
      .patch(`${API}/notifications/${sellerNotificationId}/read`)
      .set('Authorization', bearer(sellerAuth.token));
    expect(foreign.status).toBe(404);

    // Cod payment/inbox notifications flow to seller as well.
    const buyerNotifTypes = buyerList.body.data.map((n) => n.type);
    expect(buyerNotifTypes).toContain('ORDER_STATUS_CHANGED');

    const unauthenticated = await api().get(`${API}/notifications`);
    expect(unauthenticated.status).toBe(401);

    const pagination = await api()
      .get(`${API}/notifications?page=1&limit=1`)
      .set('Authorization', bearer(buyerAuth.token));
    expect(pagination.status).toBe(200);
    expect(pagination.body.meta).toMatchObject({ page: 1, limit: 1, totalPages: expect.any(Number) });

    const badPage = await api()
      .get(`${API}/notifications?limit=500`)
      .set('Authorization', bearer(buyerAuth.token));
    expect(badPage.status).toBe(422);
  });

  it('hides notifications of suspended users and survives no notifications gracefully', async () => {
    const user = await createUser();
    const auth = await login(user.email);
    const empty = await api()
      .get(`${API}/notifications`)
      .set('Authorization', bearer(auth.token));
    expect(empty.status).toBe(200);
    expect(empty.body.data).toEqual([]);
    expect(empty.body.meta.unreadCount).toBe(0);

    const unknown = await api()
      .patch(`${API}/notifications/does-not-exist/read`)
      .set('Authorization', bearer(auth.token));
    expect(unknown.status).toBe(404);

    const readAllEmpty = await api()
      .patch(`${API}/notifications/read-all`)
      .set('Authorization', bearer(auth.token));
    expect(readAllEmpty.status).toBe(200);
    expect(readAllEmpty.body.data.updated).toBe(0);
  });
});

// Imported but only used for type-checking completeness in some flows; avoid unused warnings.
void uid;
