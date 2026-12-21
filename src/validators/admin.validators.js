import { z } from 'zod';
import { idSchema, trimmedString } from './common.js';
import { REPORT_TARGET_TYPES } from '../constants/enums.js';

export const adminUserIdParamsSchema = z.object({
  params: z.object({ id: idSchema }),
});

export const adminSalespeopleQuerySchema = z.object({
  query: z.object({
    status: z.enum(['PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED']).optional(),
    search: z.string().trim().max(120).optional(),
    page: z.coerce.number().int().positive().optional(),
    limit: z.coerce.number().int().positive().max(100).optional(),
  }),
});

export const salespersonIdParamsSchema = z.object({
  params: z.object({ id: idSchema }),
});

export const rejectSalespersonSchema = z.object({
  params: z.object({ id: idSchema }),
  body: z.object({
    reason: trimmedString(3, 1000, 'Reason'),
  }),
});

export const suspendSalespersonSchema = z.object({
  params: z.object({ id: idSchema }),
  body: z.object({
    reason: trimmedString(3, 1000, 'Reason'),
  }),
});

export const approveSalespersonSchema = z.object({
  params: z.object({ id: idSchema }),
  body: z
    .object({
      commissionRate: z.coerce.number().min(0).max(1).optional(),
    })
    .optional()
    .default({}),
});

export const updateSettingSchema = z.object({
  params: z.object({
    key: z
      .string()
      .trim()
      .min(2)
      .max(80)
      .regex(/^[a-z0-9_.]+$/, 'Invalid setting key'),
  }),
  body: z.object({
    value: z.unknown(),
    description: z.string().trim().max(300).optional(),
  }),
});

export const createAnnouncementSchema = z.object({
  body: z.object({
    title: trimmedString(3, 120, 'Title'),
    body: trimmedString(3, 2000, 'Body'),
    audience: z.enum(['ALL', 'USER', 'SALESPERSON']).optional(),
  }),
});

export const auditLogQuerySchema = z.object({
  query: z.object({
    actorId: idSchema.optional(),
    action: z.string().trim().max(120).optional(),
    entityType: z.string().trim().max(80).optional(),
    entityId: idSchema.optional(),
    from: z.string().datetime().optional(),
    to: z.string().datetime().optional(),
    page: z.coerce.number().int().positive().optional(),
    limit: z.coerce.number().int().positive().max(100).optional(),
  }),
});

export const adminRefundListQuerySchema = z.object({
  query: z.object({
    status: z.enum(['PENDING', 'APPROVED', 'PROCESSING', 'REJECTED', 'PROCESSED']).optional(),
    orderId: idSchema.optional(),
    page: z.coerce.number().int().positive().optional(),
    limit: z.coerce.number().int().positive().max(100).optional(),
  }),
});

export const adminReportQuery = z.object({
  query: z.object({
    status: z.enum(['OPEN', 'REVIEWING', 'RESOLVED', 'DISMISSED']).optional(),
    targetType: z.enum(REPORT_TARGET_TYPES).optional(),
    page: z.coerce.number().int().positive().optional(),
    limit: z.coerce.number().int().positive().max(100).optional(),
  }),
});

export const sellerOrderQuerySchema = z.object({
  query: z.object({
    status: z
      .enum([
        'PENDING',
        'CONFIRMED',
        'PROCESSING',
        'READY_FOR_SHIPMENT',
        'SHIPPED',
        'OUT_FOR_DELIVERY',
        'DELIVERED',
        'CANCELLED',
        'RETURN_REQUESTED',
        'RETURNED',
        'REFUNDED',
        'DISPUTED',
      ])
      .optional(),
    search: z.string().trim().max(120).optional(),
    page: z.coerce.number().int().positive().optional(),
    limit: z.coerce.number().int().positive().max(100).optional(),
  }),
});

export const notificationQuerySchema = z.object({
  query: z.object({
    unreadOnly: z
      .preprocess((value) => {
        if (value === undefined || value === '') return undefined;
        return value === true || value === 'true' || value === '1';
      }, z.boolean().optional()),
    page: z.coerce.number().int().positive().optional(),
    limit: z.coerce.number().int().positive().max(100).optional(),
  }),
});

export const notificationIdParamsSchema = z.object({
  params: z.object({ id: idSchema }),
});

export const salespersonProfileParamsSchema = z.object({
  params: z.object({ id: idSchema }),
});
