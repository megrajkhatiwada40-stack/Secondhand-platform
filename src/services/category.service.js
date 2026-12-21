import prisma from '../config/prisma.js';
import ApiError from '../utils/ApiError.js';
import { uniqueSlug } from '../utils/slug.js';
import { recordAudit } from './audit.service.js';

const categorySelect = {
  id: true,
  name: true,
  slug: true,
  description: true,
  imageUrl: true,
  parentId: true,
  isActive: true,
  sortOrder: true,
  createdAt: true,
  updatedAt: true,
};

function serializeCategory(category) {
  if (!category) return null;
  const result = {
    id: category.id,
    name: category.name,
    slug: category.slug,
    description: category.description,
    imageUrl: category.imageUrl,
    parentId: category.parentId,
    isActive: category.isActive,
    sortOrder: category.sortOrder,
    createdAt: category.createdAt,
    updatedAt: category.updatedAt,
  };
  if (category.children) result.children = category.children.map(serializeCategory);
  if (category.parent) result.parent = serializeCategory(category.parent);
  if (category._count) result.productCount = category._count.products;
  return result;
}

export async function listPublicCategories() {
  const categories = await prisma.category.findMany({
    where: { isActive: true },
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    include: {
      _count: {
        select: {
          products: {
            where: {
              status: 'APPROVED',
              isHidden: false,
              deletedAt: null,
              seller: { status: 'ACTIVE', salespersonProfile: { is: { status: 'APPROVED' } } },
            },
          },
        },
      },
    },
  });
  const byId = new Map(categories.map((c) => [c.id, { ...c, children: [] }]));
  const roots = [];
  for (const category of byId.values()) {
    if (category.parentId && byId.has(category.parentId)) {
      byId.get(category.parentId).children.push(category);
    } else {
      roots.push(category);
    }
  }
  return roots.map(serializeCategory);
}

export async function listAdminCategories() {
  const categories = await prisma.category.findMany({
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    include: { _count: { select: { products: true, children: true } } },
  });
  return categories.map((category) => ({
    ...serializeCategory(category),
    totalProducts: category._count.products,
    childrenCount: category._count.children,
  }));
}

export async function getCategory(idOrSlug, { includeInactive = false } = {}) {
  const category = await prisma.category.findFirst({
    where: {
      OR: [{ id: idOrSlug }, { slug: idOrSlug }],
      ...(includeInactive ? {} : { isActive: true }),
    },
    include: {
      children: {
        where: includeInactive ? {} : { isActive: true },
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        include: { _count: { select: { products: true } } },
      },
      parent: true,
    },
  });
  if (!category) throw ApiError.notFound('Category not found');
  return serializeCategory(category);
}

async function assertValidParent(parentId, selfId = null) {
  if (!parentId) return;
  if (parentId === selfId) {
    throw ApiError.badRequest('A category cannot be its own parent', { code: 'INVALID_PARENT' });
  }
  let current = await prisma.category.findUnique({ where: { id: parentId } });
  if (!current) throw ApiError.badRequest('Parent category does not exist', { code: 'INVALID_PARENT' });

  // Walk up to prevent circular references.
  let guard = 0;
  while (current.parentId && guard < 50) {
    if (current.parentId === selfId) {
      throw ApiError.badRequest('Category hierarchy cannot contain a cycle', {
        code: 'CATEGORY_CYCLE',
      });
    }
    current = await prisma.category.findUnique({ where: { id: current.parentId } });
    if (!current) break;
    guard += 1;
  }
}

async function generateUniqueCategorySlug(name) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const slug = uniqueSlug(name, 'category');
    const exists = await prisma.category.findUnique({ where: { slug } });
    if (!exists) return slug;
  }
  throw ApiError.internal('Could not generate a unique category slug');
}

export async function createCategory({ data, actorId, req }) {
  await assertValidParent(data.parentId);
  const slug = data.slug || (await generateUniqueCategorySlug(data.name));

  const category = await prisma.category.create({
    data: {
      name: data.name,
      slug,
      description: data.description ?? null,
      imageUrl: data.imageUrl ?? null,
      parentId: data.parentId ?? null,
      isActive: data.isActive ?? true,
      sortOrder: data.sortOrder ?? 0,
    },
    include: { _count: { select: { products: true } } },
  });

  await recordAudit(
    {
      actorId,
      action: 'category.created',
      entityType: 'Category',
      entityId: category.id,
      metadata: { name: category.name, slug: category.slug },
      req,
    }
  );
  return serializeCategory(category);
}

export async function updateCategory({ id, data, actorId, req }) {
  const existing = await prisma.category.findUnique({ where: { id } });
  if (!existing) throw ApiError.notFound('Category not found');

  if (data.parentId !== undefined) {
    await assertValidParent(data.parentId, id);
  }

  if (data.slug && data.slug !== existing.slug) {
    const clash = await prisma.category.findUnique({ where: { slug: data.slug } });
    if (clash) throw ApiError.conflict('A category with this slug already exists', { code: 'SLUG_IN_USE' });
  }

  const category = await prisma.category.update({
    where: { id },
    data: {
      ...(data.name !== undefined ? { name: data.name } : {}),
      ...(data.slug !== undefined ? { slug: data.slug } : {}),
      ...(data.description !== undefined ? { description: data.description } : {}),
      ...(data.imageUrl !== undefined ? { imageUrl: data.imageUrl } : {}),
      ...(data.parentId !== undefined ? { parentId: data.parentId } : {}),
      ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
      ...(data.sortOrder !== undefined ? { sortOrder: data.sortOrder } : {}),
    },
    include: { _count: { select: { products: true } } },
  });

  await recordAudit(
    {
      actorId,
      action: 'category.updated',
      entityType: 'Category',
      entityId: id,
      metadata: { changes: data },
      req,
    }
  );
  return serializeCategory(category);
}

export async function deleteCategory({ id, actorId, req }) {
  const category = await prisma.category.findUnique({
    where: { id },
    include: { _count: { select: { products: true, children: true } } },
  });
  if (!category) throw ApiError.notFound('Category not found');
  if (category._count.products > 0) {
    throw ApiError.conflict('Cannot delete a category that still has products. Deactivate it instead.', {
      code: 'CATEGORY_IN_USE',
    });
  }
  if (category._count.children > 0) {
    throw ApiError.conflict('Cannot delete a category that has subcategories', {
      code: 'CATEGORY_HAS_CHILDREN',
    });
  }

  await prisma.category.delete({ where: { id } });
  await recordAudit(
    {
      actorId,
      action: 'category.deleted',
      entityType: 'Category',
      entityId: id,
      metadata: { name: category.name, slug: category.slug },
      req,
    }
  );
  return { id, deleted: true };
}

export default {
  listPublicCategories,
  listAdminCategories,
  getCategory,
  createCategory,
  updateCategory,
  deleteCategory,
};
