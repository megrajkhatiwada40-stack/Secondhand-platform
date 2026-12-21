import { z } from 'zod';
import { idSchema, trimmedString } from './common.js';

export const startConversationSchema = z.object({
  body: z.object({
    sellerId: idSchema,
    productId: idSchema.optional(),
  }),
});

export const conversationIdParamsSchema = z.object({
  params: z.object({ id: idSchema }),
});

export const sendMessageSchema = z.object({
  params: z.object({ id: idSchema }),
  body: z.object({
    body: trimmedString(1, 4000, 'Message'),
  }),
});

export const conversationListQuerySchema = z.object({
  query: z.object({
    page: z.coerce.number().int().positive().optional(),
    limit: z.coerce.number().int().positive().max(100).optional(),
  }),
});

export const messagesQuerySchema = z.object({
  query: z.object({
    page: z.coerce.number().int().positive().optional(),
    limit: z.coerce.number().int().positive().max(100).optional(),
  }),
});
