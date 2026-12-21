import prisma from '../config/prisma.js';
import ApiError from '../utils/ApiError.js';
import { getPagination, buildMeta } from '../utils/pagination.js';
import { uniqueSlug } from '../utils/slug.js';
import { SORTABLE_PRODUCT_FIELDS } from '../constants/enums.js';
import { recordAudit } from './audit.service.js';
import { notify } from './notification.service.js';

export const productInclude = {
  images: {
    orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }, { createdAt: 'asc' }],
    select: { id: true, url: true, publicId: true, alt: true, sortOrder: true, isPrimary: true },
  },
  specifications: {
    orderBy: { name: 'asc' },
    select: { id: true, name: true, value: true },
  },
  category: { select: { id: true, name: true, slug: true, parentId: true, isActive: true } },
  seller: {
    select: {
      id: true,
      fullName: true,
      avatarUrl: true,
      status: true,
      createdAt: true,
      salespersonProfile: {
        select: { id: true, businessName: true, city: true, status: true, approvedAt: true },
      },
    },
  },
};

export function serializeProduct(product) {
  if (!product) return null;
  return {
    id: product.id,
    sellerId: product.sellerId,
    categoryId: product.categoryId,
    title: product.title,
    slug: product.slug,
    description: product.description,
    brand: product.brand,
    model: product.model,
    condition: product.condition,
    price: Number(product.price),
    originalPrice: product.originalPrice == null ? null : Number(product.originalPrice),
    negotiable: product.negotiable,
    location: product.location,
    stock: product.stock,
    availability: product.availability,
    status: product.status,
    isHidden: product.isHidden,
    rejectionReason: product.rejectionReason,
    approvedAt: product.approvedAt,
    approvedById: product.approvedById,
    viewsCount: product.viewsCount,
    soldCount: product.soldCount,
    wishlistCount: product.wishlistCount,
    ratingAvg: Number(product.ratingAvg),
    reviewCount: product.reviewCount,
    category: product.category
      ? {
          id: product.category.id,
          name: product.category.name,
          slug: product.category.slug,
          parentId: product.category.parentId,
        }
      : undefined,
    seller: product.seller ?? undefined,
    images: product.images
      ? product.images.map((image) => ({
          id: image.id,
          url: image.url,
          alt: image.alt,
          sortOrder: image.sortOrder,
          isPrimary: image.isPrimary,
        }))
      : undefined,
    specifications: product.specifications
      ? product.specifications.map((spec) => ({ id: spec.id, name: spec.name, value: spec.value }))
      : undefined,
    createdAt: product.createdAt,
    updatedAt: product.updatedAt,
    deletedAt: product.deletedAt ?? undefined,
  };
}

export function publicVisibilityWhere() {
  return {
    status: 'APPROVED',
    isHidden: false,
    deletedAt: null,
    availability: true,
    category: { isActive: true },
    seller: {
      status: 'ACTIVE',
      salespersonProfile: { is: { status: 'APPROVED' } },
    },
  };
}

/**
 * Returns an ApiError when a buyer cannot purchase the product, otherwise null.
 * Expects product.seller with salespersonProfile to be loaded.
 */
export function purchasabilityError(product, buyerId) {
  if (!product || product.deletedAt) return ApiError.notFound('Product not found');
  if (product.status !== 'APPROVED' || product.isHidden) {
    return ApiError.unprocessable('This product is not available for purchase', {
      code: 'PRODUCT_UNAVAILABLE',
    });
  }
  if (!product.category || product.category.isActive !== true) {
    return ApiError.unprocessable('This product category is currently unavailable', {
      code: 'PRODUCT_UNAVAILABLE',
    });
  }
  if (!product.availability) {
    return ApiError.unprocessable('This product is currently unavailable', {
      code: 'PRODUCT_UNAVAILABLE',
    });
  }
  if (product.stock <= 0) {
    return ApiError.unprocessable('This product is out of stock', { code: 'OUT_OF_STOCK' });
  }
  if (product.sellerId === buyerId) {
    return ApiError.unprocessable('You cannot purchase your own product', {
      code: 'CANNOT_BUY_OWN_PRODUCT',
    });
  }
  if (
    !product.seller ||
    product.seller.status !== 'ACTIVE' ||
    product.seller.salespersonProfile?.status !== 'APPROVED'
  ) {
    return ApiError.unprocessable('This seller is not currently able to sell', {
      code: 'SELLER_UNAVAILABLE',
    });
  }
  return null;
}

export async function getApprovedSellerProfile(userId, client = prisma) {
  const profile = await client.salespersonProfile.findUnique({ where: { userId } });
  if (!profile) {
    throw ApiError.forbidden('Salesperson profile not found', {
      code: 'SALESPERSON_PROFILE_MISSING',
    });
  }
  if (profile.status !== 'APPROVED') {
    throw ApiError.forbidden('Your salesperson account is not approved to sell yet', {
      code: 'SALESPERSON_NOT_APPROVED',
      details: { status: profile.status },
    });
  }
  return profile;
}

function normalizeImages(images = []) {
  const primaryIndex = Math.max(
    0,
    images.findIndex((image) => image.isPrimary)
  );
  return images.map((image, index) => ({
    url: image.url,
    publicId: image.publicId ?? null,
    alt: image.alt ?? null,
    sortOrder: image.sortOrder ?? index,
    isPrimary: index === primaryIndex,
  }));
}

function normalizeSpecifications(specs = []) {
  return specs.map((spec) => ({ name: spec.name, value: spec.value }));
}

function assertValidPricing(price, originalPrice) {
  if (price <= 0) {
    throw ApiError.unprocessable('Price must be greater than zero', { code: 'INVALID_PRICE' });
  }
  if (originalPrice != null && originalPrice < price) {
    throw ApiError.unprocessable('Original price cannot be lower than the selling price', {
      code: 'INVALID_ORIGINAL_PRICE',
    });
  }
}

async function getActiveCategory(categoryId, client = prisma) {
  const category = await client.category.findUnique({ where: { id: categoryId } });
  if (!category || !category.isActive) {
    throw ApiError.unprocessable('Selected category does not exist or is inactive', {
      code: 'INVALID_CATEGORY',
    });
  }
  return category;
}

async function findCategorySubtreeIds(identifier, client = prisma) {
  const root = await client.category.findFirst({
    where: { isActive: true, OR: [{ id: identifier }, { slug: identifier }] },
    select: { id: true },
  });
  if (!root) return [];
  const all = await client.category.findMany({
    where: { isActive: true },
    select: { id: true, parentId: true },
  });
  const ids = new Set([root.id]);
  let frontier = [root.id];
  while (frontier.length > 0) {
    const children = all.filter((c) => c.parentId && frontier.includes(c.parentId)).map((c) => c.id);
    frontier = children.filter((id) => !ids.has(id));
    frontier.forEach((id) => ids.add(id));
  }
  return [...ids];
}

export async function listPublicProducts(query) {
  const { page, limit, skip, take } = getPagination(query);
  const where = publicVisibilityWhere();

  if (query.availability === false) where.availability = false;
  if (query.availability === true) where.availability = true;

  if (query.q) {
    where.OR = [
      { title: { contains: query.q, mode: 'insensitive' } },
      { brand: { contains: query.q, mode: 'insensitive' } },
      { model: { contains: query.q, mode: 'insensitive' } },
      { description: { contains: query.q, mode: 'insensitive' } },
    ];
  }
  const categoryIdentifier = query.categoryId || query.category;
  if (categoryIdentifier) {
    const ids = await findCategorySubtreeIds(categoryIdentifier);
    where.categoryId = { in: ids };
  }
  if (query.sellerId) where.sellerId = query.sellerId;
  if (query.condition) where.condition = query.condition;
  if (query.location) where.location = { contains: query.location, mode: 'insensitive' };
  if (query.negotiable !== undefined) where.negotiable = query.negotiable;
  if (query.minPrice !== undefined || query.maxPrice !== undefined) {
    where.price = {};
    if (query.minPrice !== undefined) where.price.gte = query.minPrice;
    if (query.maxPrice !== undefined) where.price.lte = query.maxPrice;
  }
  if (query.minRating !== undefined) where.ratingAvg = { gte: query.minRating };

  const orderBy = [SORTABLE_PRODUCT_FIELDS[query.sort] || SORTABLE_PRODUCT_FIELDS.newest];
  if (query.sort !== 'newest') orderBy.push({ createdAt: 'desc' });

  const [items, total] = await prisma.$transaction([
    prisma.product.findMany({
      where,
      include: productInclude,
      orderBy,
      skip,
      take,
    }),
    prisma.product.count({ where }),
  ]);

  return { items: items.map(serializeProduct), meta: buildMeta({ page, limit, total }) };
}

export async function getPublicProduct(id, user = null) {
  const product = await prisma.product.findUnique({
    where: { id },
    include: productInclude,
  });
  if (!product || product.deletedAt) throw ApiError.notFound('Product not found');

  const publiclyVisible =
    product.status === 'APPROVED' &&
    !product.isHidden &&
    product.category?.isActive === true &&
    product.seller?.status === 'ACTIVE' &&
    product.seller?.salespersonProfile?.status === 'APPROVED';

  const isOwner = user && user.id === product.sellerId;
  const isAdmin = user && user.role === 'ADMIN';
  if (!publiclyVisible && !isOwner && !isAdmin) {
    throw ApiError.notFound('Product not found');
  }

  if (publiclyVisible) {
    await prisma.product.update({
      where: { id: product.id },
      data: { viewsCount: { increment: 1 } },
    });
    product.viewsCount += 1;
  }

  return serializeProduct(product);
}

export async function getSellerProduct(userId, id) {
  const product = await prisma.product.findFirst({
    where: { id, sellerId: userId, deletedAt: null },
    include: productInclude,
  });
  if (!product) throw ApiError.notFound('Product not found');
  return serializeProduct(product);
}

export async function listSellerProducts(userId, query) {
  const { page, limit, skip, take } = getPagination(query);
  const where = { sellerId: userId, deletedAt: null };
  if (query.status) where.status = query.status;
  if (query.search) {
    where.OR = [
      { title: { contains: query.search, mode: 'insensitive' } },
      { brand: { contains: query.search, mode: 'insensitive' } },
      { model: { contains: query.search, mode: 'insensitive' } },
    ];
  }

  const [items, total] = await prisma.$transaction([
    prisma.product.findMany({
      where,
      include: productInclude,
      orderBy: { createdAt: 'desc' },
      skip,
      take,
    }),
    prisma.product.count({ where }),
  ]);
  return { items: items.map(serializeProduct), meta: buildMeta({ page, limit, total }) };
}

export async function createProduct(userId, data) {
  await getApprovedSellerProfile(userId);
  await getActiveCategory(data.categoryId);
  assertValidPricing(data.price, data.originalPrice ?? null);

  const images = normalizeImages(data.images || []);
  const specifications = normalizeSpecifications(data.specifications || []);

  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const product = await prisma.product.create({
        data: {
          sellerId: userId,
          categoryId: data.categoryId,
          title: data.title,
          slug: uniqueSlug(data.title, 'product'),
          description: data.description,
          brand: data.brand ?? null,
          model: data.model ?? null,
          condition: data.condition,
          price: data.price,
          originalPrice: data.originalPrice ?? null,
          negotiable: data.negotiable ?? false,
          location: data.location,
          stock: data.stock,
          availability: data.availability ?? true,
          status: 'DRAFT',
          images: { create: images },
          specifications: { create: specifications },
          history: {
            create: {
              actorId: userId,
              action: 'CREATED',
              changes: {
                title: data.title,
                price: data.price,
                stock: data.stock,
                status: 'DRAFT',
              },
            },
          },
        },
        include: productInclude,
      });
      return serializeProduct(product);
    } catch (error) {
      if (error?.code === 'P2002' && attempt < 2) continue;
      throw error;
    }
  }
  throw ApiError.internal('Could not create product');
}

function productChangedFields(existing, data) {
  const diff = {};
  const scalarFields = [
    'title',
    'description',
    'categoryId',
    'brand',
    'model',
    'condition',
    'price',
    'originalPrice',
    'negotiable',
    'location',
  ];
  for (const field of scalarFields) {
    if (data[field] === undefined) continue;
    const oldValue = existing[field] == null ? null : existing[field];
    const newValue = data[field] == null ? null : data[field];
    if (String(oldValue) !== String(newValue)) {
      diff[field] = { from: oldValue, to: newValue };
    }
  }
  return diff;
}

export async function updateProduct(userId, id, data) {
  await getApprovedSellerProfile(userId);

  const existing = await prisma.product.findUnique({
    where: { id },
    include: { images: true, specifications: true },
  });
  if (!existing || existing.deletedAt) throw ApiError.notFound('Product not found');
  if (existing.sellerId !== userId) {
    throw ApiError.forbidden('You can only edit your own products', {
      code: 'PRODUCT_OWNERSHIP_VIOLATION',
    });
  }
  if (existing.status === 'SOLD' || existing.status === 'ARCHIVED') {
    throw ApiError.conflict(`Products in ${existing.status} state cannot be edited`, {
      code: 'INVALID_PRODUCT_STATE',
    });
  }

  if (data.categoryId && data.categoryId !== existing.categoryId) {
    await getActiveCategory(data.categoryId);
  }

  const nextPrice = data.price !== undefined ? data.price : Number(existing.price);
  const nextOriginalPrice =
    data.originalPrice !== undefined
      ? data.originalPrice
      : existing.originalPrice != null
        ? Number(existing.originalPrice)
        : null;
  assertValidPricing(nextPrice, nextOriginalPrice);

  const imagesChanged = data.images !== undefined;
  const specsChanged = data.specifications !== undefined;
  if (imagesChanged && data.images.length === 0) {
    throw ApiError.unprocessable('A product must keep at least one image', {
      code: 'IMAGE_REQUIRED',
    });
  }

  const diff = productChangedFields(existing, data);
  if (imagesChanged) {
    diff.images = {
      from: existing.images.map((img) => img.url),
      to: data.images.map((img) => img.url),
    };
  }
  if (specsChanged) {
    diff.specifications = {
      from: existing.specifications.map((s) => ({ name: s.name, value: s.value })),
      to: data.specifications,
    };
  }
  const contentChanged = Object.keys(diff).length > 0;

  const updateData = {
    ...(data.title !== undefined ? { title: data.title } : {}),
    ...(data.description !== undefined ? { description: data.description } : {}),
    ...(data.categoryId !== undefined ? { categoryId: data.categoryId } : {}),
    ...(data.brand !== undefined ? { brand: data.brand } : {}),
    ...(data.model !== undefined ? { model: data.model } : {}),
    ...(data.condition !== undefined ? { condition: data.condition } : {}),
    ...(data.price !== undefined ? { price: data.price } : {}),
    ...(data.originalPrice !== undefined ? { originalPrice: data.originalPrice } : {}),
    ...(data.negotiable !== undefined ? { negotiable: data.negotiable } : {}),
    ...(data.location !== undefined ? { location: data.location } : {}),
    ...(data.availability !== undefined ? { availability: data.availability } : {}),
  };

  if (imagesChanged) {
    updateData.images = { deleteMany: {}, create: normalizeImages(data.images) };
  }
  if (specsChanged) {
    updateData.specifications = { deleteMany: {}, create: normalizeSpecifications(data.specifications) };
  }

  if (contentChanged && existing.status === 'APPROVED') {
    // Significant edits to a live listing must be re-moderated.
    updateData.status = 'PENDING';
    updateData.approvedAt = null;
    updateData.approvedById = null;
    updateData.rejectionReason = null;
  }

  if (contentChanged) {
    updateData.history = {
      create: {
        actorId: userId,
        action: existing.status === 'APPROVED' ? 'UPDATED_RESUBMITTED_FOR_MODERATION' : 'UPDATED',
        changes: diff,
      },
    };
  }

  const product = await prisma.product.update({
    where: { id },
    data: updateData,
    include: productInclude,
  });
  return serializeProduct(product);
}

export async function submitProduct(userId, id) {
  await getApprovedSellerProfile(userId);
  const product = await prisma.product.findUnique({
    where: { id },
    include: { _count: { select: { images: true } }, category: true },
  });
  if (!product || product.deletedAt) throw ApiError.notFound('Product not found');
  if (product.sellerId !== userId) {
    throw ApiError.forbidden('You can only submit your own products', {
      code: 'PRODUCT_OWNERSHIP_VIOLATION',
    });
  }
  if (product.status === 'PENDING') {
    throw ApiError.conflict('This product is already awaiting moderation', {
      code: 'ALREADY_SUBMITTED',
    });
  }
  if (product.status !== 'DRAFT' && product.status !== 'REJECTED') {
    throw ApiError.conflict(`Products in ${product.status} state cannot be submitted`, {
      code: 'INVALID_PRODUCT_STATE',
    });
  }
  if (product.stock < 1) {
    throw ApiError.unprocessable('Add stock before submitting for approval', {
      code: 'STOCK_REQUIRED',
    });
  }
  if (product._count.images < 1) {
    throw ApiError.unprocessable('Add at least one product image before submitting', {
      code: 'IMAGE_REQUIRED',
    });
  }
  if (!product.category?.isActive) {
    throw ApiError.unprocessable('The selected category is no longer active', {
      code: 'INVALID_CATEGORY',
    });
  }

  const updated = await prisma.product.update({
    where: { id },
    data: {
      status: 'PENDING',
      rejectionReason: null,
      isHidden: false,
      history: {
        create: { actorId: userId, action: 'SUBMITTED_FOR_MODERATION', changes: { status: 'PENDING' } },
      },
    },
    include: productInclude,
  });
  return serializeProduct(updated);
}

export async function updateProductStock(userId, id, { stock, availability }) {
  await getApprovedSellerProfile(userId);
  const product = await prisma.product.findUnique({ where: { id } });
  if (!product || product.deletedAt) throw ApiError.notFound('Product not found');
  if (product.sellerId !== userId) {
    throw ApiError.forbidden('You can only manage stock for your own products', {
      code: 'PRODUCT_OWNERSHIP_VIOLATION',
    });
  }
  if (product.status === 'ARCHIVED') {
    throw ApiError.conflict('Archived products cannot be restocked', { code: 'INVALID_PRODUCT_STATE' });
  }

  const data = { stock };
  if (stock === 0) {
    data.availability = false;
    if (product.status === 'APPROVED') data.status = 'SOLD';
  } else {
    data.availability = availability ?? true;
    if (product.status === 'SOLD') data.status = 'APPROVED';
  }

  const updated = await prisma.product.update({
    where: { id },
    data: {
      ...data,
      history: {
        create: {
          actorId: userId,
          action: 'STOCK_UPDATED',
          changes: {
            stock: { from: product.stock, to: stock },
            availability: { from: product.availability, to: data.availability },
            status: { from: product.status, to: data.status ?? product.status },
          },
        },
      },
    },
    include: productInclude,
  });
  return serializeProduct(updated);
}

export async function deleteSellerProduct(userId, id) {
  const product = await prisma.product.findUnique({ where: { id } });
  if (!product || product.deletedAt) throw ApiError.notFound('Product not found');
  if (product.sellerId !== userId) {
    throw ApiError.forbidden('You can only delete your own products', {
      code: 'PRODUCT_OWNERSHIP_VIOLATION',
    });
  }
  const now = new Date();
  await prisma.$transaction([
    prisma.product.update({
      where: { id },
      data: {
        deletedAt: now,
        status: 'ARCHIVED',
        isHidden: true,
        availability: false,
        wishlistCount: 0,
        history: {
          create: { actorId: userId, action: 'DELETED', changes: { status: 'ARCHIVED' } },
        },
      },
    }),
    prisma.cartItem.deleteMany({ where: { productId: id } }),
    prisma.wishlistItem.deleteMany({ where: { productId: id } }),
  ]);
  return { id, deleted: true };
}

export async function getSellerProductStats(userId, id) {
  const product = await prisma.product.findFirst({
    where: { id, sellerId: userId, deletedAt: null },
    select: { id: true, title: true, viewsCount: true, wishlistCount: true, soldCount: true, stock: true, status: true },
  });
  if (!product) throw ApiError.notFound('Product not found');

  const delivered = await prisma.orderItem.aggregate({
    where: { productId: id, order: { status: 'DELIVERED' } },
    _sum: { quantity: true, subtotal: true },
    _count: { _all: true },
  });
  const completedOrders = await prisma.orderItem.count({
    where: { productId: id, order: { status: 'DELIVERED' } },
  });

  return {
    productId: product.id,
    title: product.title,
    status: product.status,
    stock: product.stock,
    viewsCount: product.viewsCount,
    wishlistCount: product.wishlistCount,
    soldCount: product.soldCount,
    deliveredOrders: completedOrders,
    deliveredUnits: delivered._sum.quantity ?? 0,
    grossSales: delivered._sum.subtotal ? Number(delivered._sum.subtotal) : 0,
  };
}

// ---------------------------------------------------------------------------
// Admin moderation
// ---------------------------------------------------------------------------

export async function listAdminProducts(query) {
  const { page, limit, skip, take } = getPagination(query);
  const where = { deletedAt: null };
  if (query.status) where.status = query.status;
  if (query.sellerId) where.sellerId = query.sellerId;
  if (query.categoryId) where.categoryId = query.categoryId;
  if (query.isHidden !== undefined) where.isHidden = query.isHidden;
  if (query.search) {
    where.OR = [
      { title: { contains: query.search, mode: 'insensitive' } },
      { brand: { contains: query.search, mode: 'insensitive' } },
      { model: { contains: query.search, mode: 'insensitive' } },
    ];
  }
  const [items, total] = await prisma.$transaction([
    prisma.product.findMany({
      where,
      include: productInclude,
      orderBy: { createdAt: 'desc' },
      skip,
      take,
    }),
    prisma.product.count({ where }),
  ]);
  return { items: items.map(serializeProduct), meta: buildMeta({ page, limit, total }) };
}

export async function getAdminProduct(id) {
  const product = await prisma.product.findUnique({
    where: { id },
    include: {
      ...productInclude,
      moderationHistory: {
        orderBy: { createdAt: 'desc' },
        include: { admin: { select: { id: true, fullName: true, email: true } } },
      },
      history: {
        orderBy: { createdAt: 'desc' },
        include: { actor: { select: { id: true, fullName: true } } },
      },
    },
  });
  if (!product) throw ApiError.notFound('Product not found');
  return {
    ...serializeProduct(product),
    moderationHistory: product.moderationHistory,
    history: product.history,
  };
}

async function loadModerationTarget(id) {
  const product = await prisma.product.findUnique({
    where: { id },
    include: { _count: { select: { images: true } }, category: true },
  });
  if (!product || product.deletedAt) throw ApiError.notFound('Product not found');
  return product;
}

export async function approveProduct({ productId, adminId, req }) {
  const product = await loadModerationTarget(productId);
  if (product.status !== 'PENDING') {
    throw ApiError.conflict(`Only pending products can be approved (current: ${product.status})`, {
      code: 'INVALID_PRODUCT_STATE',
    });
  }
  if (product._count.images < 1) {
    throw ApiError.unprocessable('Product has no images to approve', { code: 'IMAGE_REQUIRED' });
  }
  if (product.stock < 1) {
    throw ApiError.unprocessable('Product has no stock to approve', { code: 'STOCK_REQUIRED' });
  }
  if (!product.category?.isActive) {
    throw ApiError.unprocessable('Product category is inactive', { code: 'INVALID_CATEGORY' });
  }

  const now = new Date();
  const updated = await prisma.$transaction(async (tx) => {
    const result = await tx.product.update({
      where: { id: productId },
      data: {
        status: 'APPROVED',
        isHidden: false,
        availability: true,
        approvedAt: now,
        approvedById: adminId,
        rejectionReason: null,
        moderationHistory: {
          create: { adminId, action: 'APPROVED', reason: 'Approved by admin' },
        },
        history: { create: { actorId: adminId, action: 'APPROVED', changes: { status: 'APPROVED' } } },
      },
      include: productInclude,
    });
    await recordAudit(
      {
        actorId: adminId,
        action: 'product.approved',
        entityType: 'Product',
        entityId: productId,
        metadata: { title: product.title, sellerId: product.sellerId },
        req,
      },
      tx
    );
    return result;
  });

  await notify({
    userId: product.sellerId,
    type: 'PRODUCT_APPROVED',
    title: 'Product approved',
    body: `Your listing "${product.title}" is now live on the marketplace.`,
    data: { productId },
  });

  return serializeProduct(updated);
}

export async function rejectProduct({ productId, adminId, reason, req }) {
  const product = await loadModerationTarget(productId);
  if (product.status !== 'PENDING') {
    throw ApiError.conflict(`Only pending products can be rejected (current: ${product.status})`, {
      code: 'INVALID_PRODUCT_STATE',
    });
  }

  const updated = await prisma.$transaction(async (tx) => {
    const result = await tx.product.update({
      where: { id: productId },
      data: {
        status: 'REJECTED',
        rejectionReason: reason,
        moderationHistory: { create: { adminId, action: 'REJECTED', reason } },
        history: {
          create: { actorId: adminId, action: 'REJECTED', changes: { status: 'REJECTED', reason } },
        },
      },
      include: productInclude,
    });
    await recordAudit(
      {
        actorId: adminId,
        action: 'product.rejected',
        entityType: 'Product',
        entityId: productId,
        metadata: { title: product.title, reason },
        req,
      },
      tx
    );
    return result;
  });

  await notify({
    userId: product.sellerId,
    type: 'PRODUCT_REJECTED',
    title: 'Product rejected',
    body: `Your listing "${product.title}" was rejected. Reason: ${reason}`,
    data: { productId, reason },
  });

  return serializeProduct(updated);
}

export async function hideProduct({ productId, adminId, reason, req }) {
  const product = await loadModerationTarget(productId);
  if (product.isHidden) {
    throw ApiError.conflict('Product is already hidden', { code: 'ALREADY_HIDDEN' });
  }
  if (product.status !== 'APPROVED') {
    throw ApiError.conflict(`Only approved products can be hidden (current: ${product.status})`, {
      code: 'INVALID_PRODUCT_STATE',
    });
  }

  const updated = await prisma.$transaction(async (tx) => {
    const result = await tx.product.update({
      where: { id: productId },
      data: {
        isHidden: true,
        moderationHistory: { create: { adminId, action: 'HIDDEN', reason } },
        history: { create: { actorId: adminId, action: 'HIDDEN', changes: { reason } } },
      },
      include: productInclude,
    });
    await recordAudit(
      {
        actorId: adminId,
        action: 'product.hidden',
        entityType: 'Product',
        entityId: productId,
        metadata: { title: product.title, reason },
        req,
      },
      tx
    );
    return result;
  });

  await notify({
    userId: product.sellerId,
    type: 'PRODUCT_HIDDEN',
    title: 'Product hidden',
    body: `Your listing "${product.title}" has been hidden by an administrator. Reason: ${reason}`,
    data: { productId, reason },
  });

  return serializeProduct(updated);
}

export async function unhideProduct({ productId, adminId, reason, req }) {
  const product = await loadModerationTarget(productId);
  if (!product.isHidden) {
    throw ApiError.conflict('Product is not hidden', { code: 'NOT_HIDDEN' });
  }
  if (product.status !== 'APPROVED') {
    throw ApiError.conflict('Only approved products can be restored', { code: 'INVALID_PRODUCT_STATE' });
  }

  const updated = await prisma.$transaction(async (tx) => {
    const result = await tx.product.update({
      where: { id: productId },
      data: {
        isHidden: false,
        moderationHistory: { create: { adminId, action: 'UNHIDDEN', reason: reason ?? 'Restored by admin' } },
        history: { create: { actorId: adminId, action: 'UNHIDDEN', changes: { reason: reason ?? null } } },
      },
      include: productInclude,
    });
    await recordAudit(
      {
        actorId: adminId,
        action: 'product.unhidden',
        entityType: 'Product',
        entityId: productId,
        metadata: { title: product.title, reason: reason ?? null },
        req,
      },
      tx
    );
    return result;
  });
  return serializeProduct(updated);
}

export async function deleteProductAdmin({ productId, adminId, reason, req }) {
  const product = await loadModerationTarget(productId);
  const now = new Date();

  await prisma.$transaction(async (tx) => {
    await tx.product.update({
      where: { id: productId },
      data: {
        deletedAt: now,
        status: 'ARCHIVED',
        isHidden: true,
        availability: false,
        wishlistCount: 0,
        moderationHistory: { create: { adminId, action: 'DELETED', reason } },
        history: {
          create: { actorId: adminId, action: 'DELETED', changes: { status: 'ARCHIVED', reason } },
        },
      },
    });
    await tx.cartItem.deleteMany({ where: { productId } });
    await tx.wishlistItem.deleteMany({ where: { productId } });
    await recordAudit(
      {
        actorId: adminId,
        action: 'product.deleted',
        entityType: 'Product',
        entityId: productId,
        metadata: { title: product.title, sellerId: product.sellerId, reason },
        req,
      },
      tx
    );
  });

  await notify({
    userId: product.sellerId,
    type: 'PRODUCT_DELETED',
    title: 'Product removed',
    body: `Your listing "${product.title}" was removed by an administrator. Reason: ${reason}`,
    data: { productId, reason },
  });

  return { id: productId, deleted: true };
}

export async function recalculateProductRating(productId, client = prisma) {
  const aggregate = await client.review.aggregate({
    where: { productId, status: 'APPROVED' },
    _avg: { rating: true },
    _count: { _all: true },
  });
  const avg = aggregate._avg.rating ? Number(aggregate._avg.rating.toFixed(2)) : 0;
  await client.product.update({
    where: { id: productId },
    data: { ratingAvg: avg, reviewCount: aggregate._count._all },
  });
  return { ratingAvg: avg, reviewCount: aggregate._count._all };
}
