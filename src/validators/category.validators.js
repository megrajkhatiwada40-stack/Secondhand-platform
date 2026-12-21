import { z } from 'zod';
import { httpUrlSchema, idSchema, trimmedString } from './common.js';

const categoryBody = z.object({
  name: trimmedString(2, 80, 'Category name'),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug must contain lowercase letters, numbers and hyphens')
    .max(80)
    .optional(),
  description: z.string().trim().max(1000).nullable().optional(),
  imageUrl: httpUrlSchema.nullable().optional(),
  parentId: idSchema.nullable().optional(),
  isActive: z.boolean().optional(),
  sortOrder: z.coerce.number().int().min(0).max(9999).optional(),
});

export const createCategorySchema = z.object({ body: categoryBody });

export const updateCategorySchema = z.object({
  params: z.object({ id: idSchema }),
  body: categoryBody
    .partial()
    .refine((data) => Object.keys(data).length > 0, {
      message: 'At least one field must be provided',
    }),
});

export const categoryIdParamsSchema = z.object({
  params: z.object({ id: idSchema }),
});
