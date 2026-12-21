import prisma from '../config/prisma.js';
import ApiError from '../utils/ApiError.js';
import { calculateDeliveryFee, toMoney } from '../utils/pricing.js';
import {
  productInclude,
  serializeProduct,
  publicVisibilityWhere,
  purchasabilityError,
} from './product.service.js';
import { getSettings } from './settings.service.js';

const cartItemInclude = {
  product: {
    include: {
      ...productInclude,
      seller: {
        select: {
          id: true,
          fullName: true,
          avatarUrl: true,
          status: true,
          salespersonProfile: {
            select: { id: true, businessName: true, city: true, status: true, approvedAt: true },
          },
        },
      },
    },
  },
};

export async function getOrCreateCart(userId, client = prisma) {
  const existing = await client.cart.findUnique({ where: { userId } });
  if (existing) return existing;
  return client.cart.upsert({
    where: { userId },
    create: { userId },
    update: {},
  });
}

export async function getCart(userId) {
  const cart = await getOrCreateCart(userId);
  const [items, settings] = await Promise.all([
    prisma.cartItem.findMany({
      where: { cartId: cart.id },
      include: cartItemInclude,
      orderBy: { createdAt: 'asc' },
    }),
    getSettings(),
  ]);

  let availableSubtotal = 0;
  let unavailableCount = 0;
  const sellerSubtotals = new Map();

  const serializedItems = items.map((item) => {
    const product = item.product;
    const error = purchasabilityError(product, userId);
    const available = !error;
    const stockIssue = item.quantity > product.stock;
    const finalError = error || (stockIssue
      ? ApiError.unprocessable(`Only ${product.stock} unit(s) available`, { code: 'INSUFFICIENT_STOCK' })
      : null);
    const isAvailable = !finalError;
    const unitPrice = Number(product.price);
    const lineTotal = toMoney(unitPrice * item.quantity);

    if (isAvailable) {
      availableSubtotal += lineTotal;
      sellerSubtotals.set(
        product.sellerId,
        (sellerSubtotals.get(product.sellerId) || 0) + lineTotal
      );
    } else {
      unavailableCount += 1;
    }

    return {
      id: item.id,
      quantity: item.quantity,
      unitPrice,
      lineTotal,
      available: isAvailable,
      issue: finalError ? { code: finalError.code || 'UNAVAILABLE', message: finalError.message } : null,
      product: serializeProduct(product),
      createdAt: item.createdAt,
    };
  });

  availableSubtotal = toMoney(availableSubtotal);
  let estimatedDeliveryFee = 0;
  for (const subtotal of sellerSubtotals.values()) {
    estimatedDeliveryFee += calculateDeliveryFee(subtotal, settings);
  }
  estimatedDeliveryFee = toMoney(estimatedDeliveryFee);

  return {
    id: cart.id,
    items: serializedItems,
    summary: {
      itemCount: serializedItems.reduce((sum, item) => sum + item.quantity, 0),
      lineItemCount: serializedItems.length,
      availableLineCount: serializedItems.length - unavailableCount,
      unavailableCount,
      subtotal: availableSubtotal,
      estimatedDeliveryFee,
      estimatedTotal: toMoney(availableSubtotal + estimatedDeliveryFee),
    },
  };
}

function assertQuantityAllowed(quantity, stock) {
  if (quantity < 1 || quantity > 99) {
    throw ApiError.unprocessable('Quantity must be between 1 and 99', { code: 'INVALID_QUANTITY' });
  }
  if (quantity > stock) {
    throw ApiError.unprocessable(`Only ${stock} unit(s) available`, {
      code: 'INSUFFICIENT_STOCK',
      details: { availableStock: stock },
    });
  }
}

export async function addToCart(userId, { productId, quantity }) {
  const cart = await getOrCreateCart(userId);

  await prisma.$transaction(
    async (tx) => {
      // Serialize cart mutations so concurrent adds cannot lose quantities.
      await tx.$queryRaw`SELECT "id" FROM "Cart" WHERE "id" = ${cart.id} FOR UPDATE`;

      const product = await tx.product.findUnique({
        where: { id: productId },
        include: {
          images: { where: { isPrimary: true }, take: 1 },
          category: { select: { isActive: true } },
          seller: { select: { id: true, status: true, salespersonProfile: { select: { status: true } } } },
        },
      });

      const error = purchasabilityError(product, userId);
      if (error) throw error;

      const existing = await tx.cartItem.findUnique({
        where: { cartId_productId: { cartId: cart.id, productId } },
      });
      const nextQuantity = (existing?.quantity || 0) + quantity;
      assertQuantityAllowed(nextQuantity, product.stock);

      if (existing) {
        await tx.cartItem.update({
          where: { id: existing.id },
          data: { quantity: nextQuantity },
        });
      } else {
        await tx.cartItem.create({
          data: { cartId: cart.id, productId, quantity: nextQuantity },
        });
      }
    },
    { timeout: 15000, maxWait: 10000 }
  );

  return getCart(userId);
}

export async function updateCartItem(userId, itemId, quantity) {
  const item = await prisma.cartItem.findFirst({
    where: { id: itemId, cart: { userId } },
    include: {
      product: {
        include: {
          category: { select: { isActive: true } },
          seller: { select: { id: true, status: true, salespersonProfile: { select: { status: true } } } },
        },
      },
    },
  });
  if (!item) throw ApiError.notFound('Cart item not found');

  const error = purchasabilityError(item.product, userId);
  if (error) throw error;
  assertQuantityAllowed(quantity, item.product.stock);

  await prisma.cartItem.update({ where: { id: item.id }, data: { quantity } });
  return getCart(userId);
}

export async function removeCartItem(userId, itemId) {
  const item = await prisma.cartItem.findFirst({ where: { id: itemId, cart: { userId } } });
  if (!item) throw ApiError.notFound('Cart item not found');
  await prisma.cartItem.delete({ where: { id: item.id } });
  return getCart(userId);
}

export async function clearCart(userId) {
  const cart = await getOrCreateCart(userId);
  await prisma.cartItem.deleteMany({ where: { cartId: cart.id } });
  return getCart(userId);
}

// ---------------------------------------------------------------------------
// Wishlist
// ---------------------------------------------------------------------------

export async function getOrCreateWishlist(userId, client = prisma) {
  const existing = await client.wishlist.findUnique({ where: { userId } });
  if (existing) return existing;
  return client.wishlist.upsert({ where: { userId }, create: { userId }, update: {} });
}

export async function getWishlist(userId) {
  const wishlist = await getOrCreateWishlist(userId);
  const items = await prisma.wishlistItem.findMany({
    where: { wishlistId: wishlist.id },
    include: {
      product: {
        include: {
          ...productInclude,
          seller: {
            select: {
              id: true,
              fullName: true,
              avatarUrl: true,
              status: true,
              salespersonProfile: { select: { id: true, businessName: true, city: true, status: true, approvedAt: true } },
            },
          },
        },
      },
    },
    orderBy: { createdAt: 'desc' },
  });

  return {
    id: wishlist.id,
    items: items.map((item) => ({
      id: item.id,
      productId: item.productId,
      addedAt: item.createdAt,
      available: !purchasabilityError(item.product, userId),
      product: serializeProduct(item.product),
    })),
  };
}

export async function addWishlistItem(userId, productId) {
  const wishlist = await getOrCreateWishlist(userId);

  const product = await prisma.product.findFirst({
    where: { id: productId, ...publicVisibilityWhere() },
    select: { id: true },
  });
  if (!product) throw ApiError.notFound('Product not available');

  const existing = await prisma.wishlistItem.findUnique({
    where: { wishlistId_productId: { wishlistId: wishlist.id, productId } },
  });
  if (existing) {
    return { added: false, alreadyExists: true, productId };
  }

  try {
    await prisma.$transaction([
      prisma.wishlistItem.create({ data: { wishlistId: wishlist.id, productId } }),
      prisma.product.update({ where: { id: productId }, data: { wishlistCount: { increment: 1 } } }),
    ]);
  } catch (error) {
    if (error?.code === 'P2002') {
      return { added: false, alreadyExists: true, productId };
    }
    throw error;
  }
  return { added: true, alreadyExists: false, productId };
}

export async function removeWishlistItem(userId, productId) {
  const wishlist = await getOrCreateWishlist(userId);
  const existing = await prisma.wishlistItem.findUnique({
    where: { wishlistId_productId: { wishlistId: wishlist.id, productId } },
  });
  if (!existing) throw ApiError.notFound('Product is not in your wishlist');

  await prisma.$transaction([
    prisma.wishlistItem.delete({ where: { id: existing.id } }),
    prisma.product.updateMany({
      where: { id: productId, wishlistCount: { gt: 0 } },
      data: { wishlistCount: { decrement: 1 } },
    }),
  ]);
  return { removed: true, productId };
}
