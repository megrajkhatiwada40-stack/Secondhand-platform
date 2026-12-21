import { z } from 'zod';
import { idSchema } from './common.js';

export const addCartItemSchema = z.object({
  body: z.object({
    productId: idSchema,
    quantity: z.coerce.number().int().min(1).max(99).default(1),
  }),
});

export const updateCartItemSchema = z.object({
  params: z.object({ id: idSchema }),
  body: z.object({
    quantity: z.coerce.number().int().min(1, 'Quantity must be at least 1').max(99),
  }),
});

export const cartItemParamsSchema = z.object({
  params: z.object({ id: idSchema }),
});

export const checkoutSchema = z.object({
  body: z.object({
    addressId: idSchema,
    paymentMethod: z.enum(['COD', 'ONLINE']),
    notes: z.string().trim().max(500).optional(),
    idempotencyKey: z.string().trim().min(8).max(120).optional(),
  }),
});

export const wishlistItemSchema = z.object({
  body: z.object({ productId: idSchema }),
});

export const wishlistItemParamsSchema = z.object({
  params: z.object({ productId: idSchema }),
});
