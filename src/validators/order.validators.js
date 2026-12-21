import { z } from 'zod';
import { idSchema, moneySchema, trimmedString } from './common.js';
import { ORDER_STATUSES } from '../constants/enums.js';

export const orderIdParamsSchema = z.object({
  params: z.object({ id: idSchema }),
});

export const updateOrderStatusSchema = z.object({
  params: z.object({ id: idSchema }),
  body: z.object({
    status: z.enum(ORDER_STATUSES),
    note: z.string().trim().max(500).optional(),
  }),
});

export const cancelOrderSchema = z.object({
  params: z.object({ id: idSchema }),
  body: z
    .object({
      reason: z.string().trim().max(500).optional(),
    })
    .optional()
    .default({}),
});

export const returnRequestSchema = z.object({
  params: z.object({ id: idSchema }),
  body: z.object({
    reason: trimmedString(5, 1000, 'Return reason'),
  }),
});

export const disputeOrderSchema = z.object({
  params: z.object({ id: idSchema }),
  body: z.object({
    reason: trimmedString(3, 1000, 'Dispute reason'),
  }),
});

export const orderListQuerySchema = z.object({
  query: z.object({
    status: z.enum(ORDER_STATUSES).optional(),
    paymentStatus: z
      .enum(['PENDING', 'PAID', 'FAILED', 'REFUNDED', 'PARTIALLY_REFUNDED'])
      .optional(),
    search: z.string().trim().max(120).optional(),
    page: z.coerce.number().int().positive().optional(),
    limit: z.coerce.number().int().positive().max(100).optional(),
  }),
});

export const adminRefundSchema = z.object({
  params: z.object({ id: idSchema }),
  body: z.object({
    amount: moneySchema.optional(),
    reason: trimmedString(3, 1000, 'Refund reason'),
  }),
});

export const adminRefundActionSchema = z.object({
  params: z.object({ id: idSchema }),
  body: z.object({
    status: z.enum(['APPROVED', 'REJECTED', 'PROCESSED']),
    note: z.string().trim().max(500).optional(),
  }),
});

export const adminOrderQuerySchema = z.object({
  query: z.object({
    status: z.enum(ORDER_STATUSES).optional(),
    buyerId: idSchema.optional(),
    sellerId: idSchema.optional(),
    paymentStatus: z
      .enum(['PENDING', 'PAID', 'FAILED', 'REFUNDED', 'PARTIALLY_REFUNDED'])
      .optional(),
    search: z.string().trim().max(120).optional(),
    page: z.coerce.number().int().positive().optional(),
    limit: z.coerce.number().int().positive().max(100).optional(),
  }),
});

export const initiateOnlinePaymentSchema = z.object({
  params: z.object({ id: idSchema }),
});
