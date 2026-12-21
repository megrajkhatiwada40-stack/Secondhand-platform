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
} from './helpers.js';

describe('Cart & wishlist', () => {
  it('adds, merges, updates, removes and clears cart items with accurate totals', async () => {
    const buyer = await createUser();
    const seller = await createSalesperson();
    const category = await createCategory();
    const product = await createProduct({
      sellerId: seller.id,
      categoryId: category.id,
      price: 1000,
      stock: 5,
    });
    const costly = await createProduct({
      sellerId: seller.id,
      categoryId: category.id,
      price: 3000,
      stock: 5,
    });
    const auth = await login(buyer.email);

    const empty = await api().get(`${API}/cart`).set('Authorization', bearer(auth.token));
    expect(empty.status).toBe(200);
    expect(empty.body.data.items).toEqual([]);
    expect(empty.body.data.summary).toMatchObject({ subtotal: 0, estimatedDeliveryFee: 0, estimatedTotal: 0 });

    const first = await addToCart(auth.token, product.id, 2);
    expect(first.status).toBe(200);
    expect(first.body.data.items).toHaveLength(1);
    expect(first.body.data.items[0]).toMatchObject({ quantity: 2, unitPrice: 1000, lineTotal: 2000, available: true });
    expect(first.body.data.summary).toMatchObject({
      itemCount: 2,
      lineItemCount: 1,
      availableLineCount: 1,
      unavailableCount: 0,
      subtotal: 2000,
      estimatedDeliveryFee: 100,
      estimatedTotal: 2100,
    });

    const merge = await addToCart(auth.token, product.id, 1);
    expect(merge.status).toBe(200);
    expect(merge.body.data.items[0].quantity).toBe(3);
    expect(merge.body.data.summary.subtotal).toBe(3000);

    await addToCart(auth.token, costly.id, 1);
    let cart = await api().get(`${API}/cart`).set('Authorization', bearer(auth.token));
    expect(cart.body.data.items).toHaveLength(2);
    // Same seller, combined subtotal at/above the free delivery threshold.
    expect(cart.body.data.summary).toMatchObject({ subtotal: 6000, estimatedDeliveryFee: 0, estimatedTotal: 6000 });

    const itemId = cart.body.data.items.find((i) => i.product.id === product.id).id;
    const updated = await api()
      .patch(`${API}/cart/items/${itemId}`)
      .set('Authorization', bearer(auth.token))
      .send({ quantity: 1 });
    expect(updated.status).toBe(200);
    expect(updated.body.data.summary).toMatchObject({ subtotal: 4000, estimatedDeliveryFee: 100, estimatedTotal: 4100 });

    const tooMany = await api()
      .patch(`${API}/cart/items/${itemId}`)
      .set('Authorization', bearer(auth.token))
      .send({ quantity: 99 });
    expect(tooMany.status).toBe(422);
    expect(tooMany.body.code).toBe('INSUFFICIENT_STOCK');

    const zero = await api()
      .patch(`${API}/cart/items/${itemId}`)
      .set('Authorization', bearer(auth.token))
      .send({ quantity: 0 });
    expect(zero.status).toBe(422);

    const removed = await api()
      .delete(`${API}/cart/items/${itemId}`)
      .set('Authorization', bearer(auth.token));
    expect(removed.status).toBe(200);
    expect(removed.body.data.items).toHaveLength(1);

    const cleared = await api().delete(`${API}/cart`).set('Authorization', bearer(auth.token));
    expect(cleared.status).toBe(200);
    expect(cleared.body.data.items).toHaveLength(0);
    expect(cleared.body.data.summary.subtotal).toBe(0);
  });

  it('serializes concurrent cart additions without losing quantities', async () => {
    const buyer = await createUser();
    const seller = await createSalesperson();
    const category = await createCategory();
    const product = await createProduct({
      sellerId: seller.id,
      categoryId: category.id,
      stock: 20,
    });
    const auth = await login(buyer.email);

    const responses = await Promise.all(
      Array.from({ length: 10 }, () => addToCart(auth.token, product.id, 1))
    );
    expect(responses.every((res) => res.status === 200)).toBe(true);

    const items = await prisma.cartItem.findMany({
      where: { productId: product.id },
    });
    expect(items).toHaveLength(1);
    expect(items[0].quantity).toBe(10);

    // The stock cap is still enforced across concurrent additions.
    const capped = await Promise.all(
      Array.from({ length: 6 }, () => addToCart(auth.token, product.id, 2))
    );
    expect(capped.some((res) => res.status === 422 && res.body.code === 'INSUFFICIENT_STOCK')).toBe(true);
    const after = await prisma.cartItem.findFirst({ where: { productId: product.id } });
    expect(after.quantity).toBeLessThanOrEqual(20);
    expect(after.quantity).toBeGreaterThanOrEqual(10);
  });

  it('rejects invalid cart additions and protects other users cart items', async () => {
    const buyer = await createUser();
    const other = await createUser();
    const seller = await createSalesperson();
    const category = await createCategory();
    const product = await createProduct({ sellerId: seller.id, categoryId: category.id, stock: 2 });
    const buyerAuth = await login(buyer.email);
    const otherAuth = await login(other.email);

    const overStock = await addToCart(buyerAuth.token, product.id, 3);
    expect(overStock.status).toBe(422);
    expect(overStock.body.code).toBe('INSUFFICIENT_STOCK');

    const missingProduct = await addToCart(buyerAuth.token, 'not-a-product', 1);
    expect(missingProduct.status).toBe(404);

    const ownProduct = await createProduct({ sellerId: buyer.id, categoryId: category.id });
    const own = await addToCart(buyerAuth.token, ownProduct.id, 1);
    expect(own.status).toBe(422);
    expect(own.body.code).toBe('CANNOT_BUY_OWN_PRODUCT');

    const pending = await createProduct({
      sellerId: seller.id,
      categoryId: category.id,
      status: 'PENDING',
    });
    const pendingRes = await addToCart(buyerAuth.token, pending.id, 1);
    expect(pendingRes.status).toBe(422);
    expect(pendingRes.body.code).toBe('PRODUCT_UNAVAILABLE');

    const hidden = await createProduct({ sellerId: seller.id, categoryId: category.id });
    await prisma.product.update({ where: { id: hidden.id }, data: { isHidden: true } });
    const hiddenRes = await addToCart(buyerAuth.token, hidden.id, 1);
    expect(hiddenRes.body.code).toBe('PRODUCT_UNAVAILABLE');

    const outOfStock = await createProduct({
      sellerId: seller.id,
      categoryId: category.id,
      stock: 0,
      status: 'SOLD',
      availability: false,
    });
    const soldRes = await addToCart(buyerAuth.token, outOfStock.id, 1);
    expect(soldRes.status).toBe(422);
    expect(soldRes.body.code).toBe('PRODUCT_UNAVAILABLE');

    const okay = await addToCart(buyerAuth.token, product.id, 1);
    expect(okay.status).toBe(200);
    const itemId = okay.body.data.items[0].id;

    const otherUpdate = await api()
      .patch(`${API}/cart/items/${itemId}`)
      .set('Authorization', bearer(otherAuth.token))
      .send({ quantity: 1 });
    expect(otherUpdate.status).toBe(404);

    const otherRemove = await api()
      .delete(`${API}/cart/items/${itemId}`)
      .set('Authorization', bearer(otherAuth.token));
    expect(otherRemove.status).toBe(404);

    // Products that become unavailable after being added stay visible with an issue flag.
    await prisma.product.update({ where: { id: product.id }, data: { isHidden: true } });
    const cart = await api().get(`${API}/cart`).set('Authorization', bearer(buyerAuth.token));
    expect(cart.body.data.items[0].available).toBe(false);
    expect(cart.body.data.items[0].issue.code).toBe('PRODUCT_UNAVAILABLE');
    expect(cart.body.data.summary).toMatchObject({
      availableLineCount: 0,
      unavailableCount: 1,
      subtotal: 0,
      estimatedDeliveryFee: 0,
    });

    const updateUnavailable = await api()
      .patch(`${API}/cart/items/${itemId}`)
      .set('Authorization', bearer(buyerAuth.token))
      .send({ quantity: 1 });
    expect(updateUnavailable.status).toBe(422);
    expect(updateUnavailable.body.code).toBe('PRODUCT_UNAVAILABLE');
  });

  it('manages wishlist items idempotently and rejects unavailable products', async () => {
    const buyer = await createUser();
    const seller = await createSalesperson();
    const category = await createCategory();
    const product = await createProduct({ sellerId: seller.id, categoryId: category.id });
    const pending = await createProduct({
      sellerId: seller.id,
      categoryId: category.id,
      status: 'PENDING',
    });
    const auth = await login(buyer.email);

    const added = await api()
      .post(`${API}/wishlist/items`)
      .set('Authorization', bearer(auth.token))
      .send({ productId: product.id });
    expect(added.status).toBe(201);
    expect(added.body.data).toMatchObject({ added: true, alreadyExists: false, productId: product.id });
    expect(added.body.data.wishlist.items).toHaveLength(1);
    expect(added.body.data.wishlist.items[0].available).toBe(true);
    expect(added.body.data.wishlist.items[0].product.title).toBe(product.title);

    const duplicate = await api()
      .post(`${API}/wishlist/items`)
      .set('Authorization', bearer(auth.token))
      .send({ productId: product.id });
    expect(duplicate.status).toBe(201);
    expect(duplicate.body.data).toMatchObject({ added: false, alreadyExists: true });

    const row = await prisma.product.findUnique({ where: { id: product.id } });
    expect(row.wishlistCount).toBe(1);

    const list = await api().get(`${API}/wishlist`).set('Authorization', bearer(auth.token));
    expect(list.status).toBe(200);
    expect(list.body.data.items).toHaveLength(1);

    const pendingAdd = await api()
      .post(`${API}/wishlist/items`)
      .set('Authorization', bearer(auth.token))
      .send({ productId: pending.id });
    expect(pendingAdd.status).toBe(404);

    const missingAdd = await api()
      .post(`${API}/wishlist/items`)
      .set('Authorization', bearer(auth.token))
      .send({ productId: 'nope' });
    expect(missingAdd.status).toBe(404);

    await prisma.product.update({ where: { id: product.id }, data: { isHidden: true } });
    const hiddenCart = await api().get(`${API}/wishlist`).set('Authorization', bearer(auth.token));
    expect(hiddenCart.body.data.items[0].available).toBe(false);

    const removed = await api()
      .delete(`${API}/wishlist/items/${product.id}`)
      .set('Authorization', bearer(auth.token));
    expect(removed.status).toBe(200);
    expect(removed.body.data).toMatchObject({ removed: true, productId: product.id });

    const afterRemove = await prisma.product.findUnique({ where: { id: product.id } });
    expect(afterRemove.wishlistCount).toBe(0);

    const removeAgain = await api()
      .delete(`${API}/wishlist/items/${product.id}`)
      .set('Authorization', bearer(auth.token));
    expect(removeAgain.status).toBe(404);
  });

  it('hides category-disabled products from cart, wishlist and checkout until reactivated', async () => {
    const buyer = await createUser();
    const seller = await createSalesperson();
    const category = await createCategory();
    const product = await createProduct({
      sellerId: seller.id,
      categoryId: category.id,
      price: 1500,
      stock: 5,
    });
    const auth = await login(buyer.email);
    const address = await addAddress(auth.token, { label: 'Home', line1: 'Baneshwor Height' });
    expect(address.status).toBe(201);

    const added = await addToCart(auth.token, product.id, 1);
    expect(added.status).toBe(200);
    expect(added.body.data.items[0].available).toBe(true);
    const wishlisted = await api()
      .post(`${API}/wishlist/items`)
      .set('Authorization', bearer(auth.token))
      .send({ productId: product.id });
    expect(wishlisted.status).toBe(201);
    expect(wishlisted.body.data.wishlist.items[0].available).toBe(true);

    await prisma.category.update({ where: { id: category.id }, data: { isActive: false } });

    const cart = await api().get(`${API}/cart`).set('Authorization', bearer(auth.token));
    expect(cart.status).toBe(200);
    expect(cart.body.data.items[0]).toMatchObject({
      available: false,
      issue: { code: 'PRODUCT_UNAVAILABLE' },
    });
    expect(cart.body.data.summary).toMatchObject({
      availableLineCount: 0,
      unavailableCount: 1,
      subtotal: 0,
    });

    const itemId = cart.body.data.items[0].id;
    const updateBlocked = await api()
      .patch(`${API}/cart/items/${itemId}`)
      .set('Authorization', bearer(auth.token))
      .send({ quantity: 2 });
    expect(updateBlocked.status).toBe(422);
    expect(updateBlocked.body.code).toBe('PRODUCT_UNAVAILABLE');

    const addBlocked = await addToCart(auth.token, product.id, 1);
    expect(addBlocked.status).toBe(422);
    expect(addBlocked.body.code).toBe('PRODUCT_UNAVAILABLE');

    const wishlist = await api().get(`${API}/wishlist`).set('Authorization', bearer(auth.token));
    expect(wishlist.status).toBe(200);
    expect(wishlist.body.data.items[0].available).toBe(false);

    const checkoutBlocked = await api()
      .post(`${API}/cart/checkout`)
      .set('Authorization', bearer(auth.token))
      .send({ addressId: address.body.data.id, paymentMethod: 'COD' });
    expect(checkoutBlocked.status).toBe(422);
    expect(checkoutBlocked.body.code).toBe('PRODUCT_UNAVAILABLE');
    expect(await prisma.order.count({ where: { buyerId: buyer.id } })).toBe(0);

    await prisma.category.update({ where: { id: category.id }, data: { isActive: true } });

    const cartRestored = await api().get(`${API}/cart`).set('Authorization', bearer(auth.token));
    expect(cartRestored.body.data.items[0]).toMatchObject({ available: true, issue: null });
    expect(cartRestored.body.data.summary).toMatchObject({
      availableLineCount: 1,
      unavailableCount: 0,
      subtotal: 1500,
    });
    const wishlistRestored = await api().get(`${API}/wishlist`).set('Authorization', bearer(auth.token));
    expect(wishlistRestored.body.data.items[0].available).toBe(true);

    const updateRestored = await api()
      .patch(`${API}/cart/items/${itemId}`)
      .set('Authorization', bearer(auth.token))
      .send({ quantity: 2 });
    expect(updateRestored.status).toBe(200);
    expect(updateRestored.body.data.summary.subtotal).toBe(3000);

    const checkoutRestored = await api()
      .post(`${API}/cart/checkout`)
      .set('Authorization', bearer(auth.token))
      .send({ addressId: address.body.data.id, paymentMethod: 'COD' });
    expect(checkoutRestored.status).toBe(201);
    expect(checkoutRestored.body.data.orders).toHaveLength(1);
  });
});

describe('Addresses', () => {
  it('creates, validates, updates and deletes addresses with default promotion', async () => {
    const user = await createUser();
    const other = await createUser();
    const auth = await login(user.email);
    const otherAuth = await login(other.email);

    const invalid = await addAddress(auth.token, { line1: 'ab' });
    expect(invalid.status).toBe(422);

    const first = await addAddress(auth.token, { label: 'Home', line1: 'Baneshwor Height' });
    expect(first.status).toBe(201);
    expect(first.body.data.isDefault).toBe(true);

    const second = await addAddress(auth.token, {
      label: 'Office',
      line1: 'Durbar Marg',
      isDefault: false,
    });
    expect(second.body.data.isDefault).toBe(false);

    const third = await addAddress(auth.token, {
      label: 'Parents',
      line1: 'Lakeside Road',
      isDefault: true,
    });
    expect(third.body.data.isDefault).toBe(true);

    const firstAfter = await prisma.address.findUnique({ where: { id: first.body.data.id } });
    expect(firstAfter.isDefault).toBe(false);

    const list = await api().get(`${API}/users/me/addresses`).set('Authorization', bearer(auth.token));
    expect(list.status).toBe(200);
    expect(list.body.data).toHaveLength(3);
    expect(list.body.data[0].id).toBe(third.body.data.id);
    expect(list.body.data[0].isDefault).toBe(true);

    const update = await api()
      .patch(`${API}/users/me/addresses/${second.body.data.id}`)
      .set('Authorization', bearer(auth.token))
      .send({ city: 'Pokhara', isDefault: true });
    expect(update.status).toBe(200);
    expect(update.body.data.city).toBe('Pokhara');
    expect(update.body.data.isDefault).toBe(true);

    const emptyUpdate = await api()
      .patch(`${API}/users/me/addresses/${second.body.data.id}`)
      .set('Authorization', bearer(auth.token))
      .send({});
    expect(emptyUpdate.status).toBe(422);

    const otherUpdate = await api()
      .patch(`${API}/users/me/addresses/${second.body.data.id}`)
      .set('Authorization', bearer(otherAuth.token))
      .send({ city: 'Hacked' });
    expect(otherUpdate.status).toBe(404);

    const otherDelete = await api()
      .delete(`${API}/users/me/addresses/${second.body.data.id}`)
      .set('Authorization', bearer(otherAuth.token));
    expect(otherDelete.status).toBe(404);

    // Deleting the default address promotes the oldest remaining address.
    const deleted = await api()
      .delete(`${API}/users/me/addresses/${second.body.data.id}`)
      .set('Authorization', bearer(auth.token));
    expect(deleted.status).toBe(200);
    expect(deleted.body.data).toMatchObject({ id: second.body.data.id, deleted: true });

    const remaining = await prisma.address.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'asc' },
    });
    expect(remaining).toHaveLength(2);
    expect(remaining[0].id).toBe(first.body.data.id);
    expect(remaining[0].isDefault).toBe(true);
  });
});
