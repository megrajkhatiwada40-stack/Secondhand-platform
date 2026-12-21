import { z } from 'zod';
import { idSchema, trimmedString } from './common.js';
import { REPORT_TARGET_TYPES } from '../constants/enums.js';

export const createReportSchema = z.object({
  body: z.object({
    targetType: z.enum(REPORT_TARGET_TYPES),
    targetId: idSchema,
    reason: trimmedString(3, 200, 'Reason'),
    description: z.string().trim().max(2000).optional(),
  }),
});

export const adminReportQuerySchema = z.object({
  query: z.object({
    status: z.enum(['OPEN', 'REVIEWING', 'RESOLVED', 'DISMISSED']).optional(),
    targetType: z.enum(REPORT_TARGET_TYPES).optional(),
    page: z.coerce.number().int().positive().optional(),
    limit: z.coerce.number().int().positive().max(100).optional(),
  }),
});

export const updateReportSchema = z.object({
  params: z.object({ id: idSchema }),
  body: z.object({
    status: z.enum(['OPEN', 'REVIEWING', 'RESOLVED', 'DISMISSED']),
    resolutionNote: z.string().trim().max(2000).optional(),
  }),
});

export const reportIdParamsSchema = z.object({
  params: z.object({ id: idSchema }),
});
