import { z } from 'zod';
import { idSchema, trimmedString } from './common.js';

export const createReviewSchema = z.object({
  body: z.object({
    orderItemId: idSchema,
    rating: z.coerce.number().int().min(1).max(5),
    comment: z.string().trim().max(2000).optional(),
  }),
});

export const adminReviewQuerySchema = z.object({
  query: z.object({
    status: z.enum(['PENDING', 'APPROVED', 'REJECTED']).optional(),
    productId: idSchema.optional(),
    page: z.coerce.number().int().positive().optional(),
    limit: z.coerce.number().int().positive().max(100).optional(),
  }),
});

export const moderateReviewSchema = z.object({
  params: z.object({ id: idSchema }),
  body: z.object({
    status: z.enum(['APPROVED', 'REJECTED']),
    reason: trimmedString(2, 1000, 'Reason').optional(),
  }),
});

export const productReviewsQuerySchema = z.object({
  query: z.object({
    page: z.coerce.number().int().positive().optional(),
    limit: z.coerce.number().int().positive().max(100).optional(),
  }),
});

export const reviewIdParamsSchema = z.object({
  params: z.object({ id: idSchema }),
});
