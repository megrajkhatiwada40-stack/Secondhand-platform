import { z } from 'zod';
import {
  booleanQuery,
  httpUrlSchema,
  idSchema,
  moneySchema,
  optionalCoercedNumber,
  trimmedString,
} from './common.js';
import { PRODUCT_CONDITIONS } from '../constants/enums.js';

const productImageSchema = z.object({
  url: httpUrlSchema,
  publicId: z.string().trim().max(255).optional(),
  alt: z.string().trim().max(200).optional(),
  isPrimary: z.boolean().optional(),
  sortOrder: z.coerce.number().int().min(0).max(100).optional(),
});

const specificationSchema = z.object({
  name: trimmedString(1, 80, 'Specification name'),
  value: trimmedString(1, 300, 'Specification value'),
});

const baseProductFields = {
  title: trimmedString(3, 150, 'Title'),
  description: trimmedString(10, 5000, 'Description'),
  categoryId: idSchema,
  brand: z.string().trim().max(80).nullable().optional(),
  model: z.string().trim().max(80).nullable().optional(),
  condition: z.enum(PRODUCT_CONDITIONS),
  price: moneySchema,
  originalPrice: moneySchema.nullable().optional(),
  negotiable: z.boolean().optional(),
  location: trimmedString(2, 120, 'Location'),
  stock: z.coerce.number().int().min(1, 'Stock must be at least 1').max(9999),
  availability: z.boolean().optional(),
  images: z.array(productImageSchema).max(10, 'A product can have at most 10 images').optional(),
  specifications: z.array(specificationSchema).max(30).optional(),
};

function validateImages(images, ctx, path = ['images']) {
  if (!images) return;
  const seen = new Set();
  images.forEach((image, index) => {
    const key = image.url.toLowerCase();
    if (seen.has(key)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Duplicate image URLs are not allowed',
        path: [...path, index, 'url'],
      });
    }
    seen.add(key);
  });
}

function validateSpecifications(specs, ctx, path = ['specifications']) {
  if (!specs) return;
  const seen = new Set();
  specs.forEach((spec, index) => {
    const key = spec.name.toLowerCase();
    if (seen.has(key)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Specification names must be unique',
        path: [...path, index, 'name'],
      });
    }
    seen.add(key);
  });
}

export const createProductSchema = z.object({
  body: z
    .object(baseProductFields)
    .superRefine((data, ctx) => {
      if (data.originalPrice != null && data.originalPrice < data.price) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Original price cannot be lower than the selling price',
          path: ['originalPrice'],
        });
      }
      validateImages(data.images, ctx);
      validateSpecifications(data.specifications, ctx);
    }),
});

const { stock: _createOnlyStock, ...updatableBaseProductFields } = baseProductFields;

const updateProductFields = {
  ...updatableBaseProductFields,
  title: baseProductFields.title.optional(),
  description: baseProductFields.description.optional(),
  categoryId: baseProductFields.categoryId.optional(),
  condition: baseProductFields.condition.optional(),
  price: baseProductFields.price.optional(),
  location: baseProductFields.location.optional(),
};

export const updateProductSchema = z.object({
  params: z.object({ id: idSchema }),
  body: z
    .object(updateProductFields)
    .superRefine((data, ctx) => {
      if (data.originalPrice != null && data.price != null && data.originalPrice < data.price) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Original price cannot be lower than the selling price',
          path: ['originalPrice'],
        });
      }
      validateImages(data.images, ctx);
      validateSpecifications(data.specifications, ctx);
    })
    .refine((data) => Object.keys(data).length > 0, {
      message: 'At least one field must be provided',
    }),
});

export const productIdParamsSchema = z.object({
  params: z.object({ id: idSchema }),
});

export const updateStockSchema = z.object({
  params: z.object({ id: idSchema }),
  body: z.object({
    stock: z.coerce.number().int().min(0, 'Stock cannot be negative').max(9999),
    availability: z.boolean().optional(),
  }),
});

export const moderationReasonSchema = z.object({
  params: z.object({ id: idSchema }),
  body: z.object({
    reason: trimmedString(3, 1000, 'Reason'),
  }),
});

export const unhideProductSchema = z.object({
  params: z.object({ id: idSchema }),
  body: z
    .object({
      reason: z.string().trim().max(1000).optional(),
    })
    .optional()
    .default({}),
});

export const adminProductQuerySchema = z.object({
  query: z.object({
    status: z
      .enum(['DRAFT', 'PENDING', 'APPROVED', 'REJECTED', 'SOLD', 'ARCHIVED'])
      .optional(),
    sellerId: idSchema.optional(),
    categoryId: idSchema.optional(),
    isHidden: booleanQuery,
    search: z.string().trim().max(120).optional(),
    page: z.coerce.number().int().positive().optional(),
    limit: z.coerce.number().int().positive().max(100).optional(),
  }),
});

export const publicProductQuerySchema = z.object({
  query: z.object({
    q: z.string().trim().max(120).optional(),
    category: z.string().trim().max(80).optional(),
    categoryId: idSchema.optional(),
    sellerId: idSchema.optional(),
    minPrice: optionalCoercedNumber,
    maxPrice: optionalCoercedNumber,
    condition: z.enum(PRODUCT_CONDITIONS).optional(),
    location: z.string().trim().max(120).optional(),
    availability: booleanQuery,
    negotiable: booleanQuery,
    minRating: optionalCoercedNumber,
    sort: z
      .enum(['newest', 'oldest', 'price-asc', 'price-desc', 'rating-desc', 'popular'])
      .default('newest'),
    page: z.coerce.number().int().positive().optional(),
    limit: z.coerce.number().int().positive().max(100).optional(),
  }),
});

export const salespersonProductQuerySchema = z.object({
  query: z.object({
    status: z
      .enum(['DRAFT', 'PENDING', 'APPROVED', 'REJECTED', 'SOLD', 'ARCHIVED'])
      .optional(),
    search: z.string().trim().max(120).optional(),
    page: z.coerce.number().int().positive().optional(),
    limit: z.coerce.number().int().positive().max(100).optional(),
  }),
});
