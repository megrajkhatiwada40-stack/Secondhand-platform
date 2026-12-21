import { z } from 'zod';
import { idSchema, trimmedString, phoneSchema } from './common.js';

export const addressBodySchema = z.object({
  label: trimmedString(1, 40, 'Label').optional(),
  fullName: trimmedString(2, 100, 'Full name'),
  phone: phoneSchema,
  line1: trimmedString(3, 200, 'Address line 1'),
  line2: z.string().trim().max(200).optional().nullable(),
  city: trimmedString(2, 100, 'City'),
  state: z.string().trim().max(100).optional().nullable(),
  postalCode: z.string().trim().max(20).optional().nullable(),
  country: trimmedString(2, 80, 'Country').optional(),
  isDefault: z.boolean().optional(),
});

export const createAddressSchema = z.object({ body: addressBodySchema });

export const updateAddressSchema = z.object({
  body: addressBodySchema
    .partial()
    .refine((data) => Object.keys(data).length > 0, {
      message: 'At least one field must be provided',
    }),
});

export const addressParamsSchema = z.object({
  params: z.object({ id: idSchema }),
});

export const adminListUsersQuerySchema = z.object({
  query: z.object({
    role: z.enum(['ADMIN', 'USER', 'SALESPERSON']).optional(),
    status: z.enum(['ACTIVE', 'SUSPENDED']).optional(),
    search: z.string().trim().max(120).optional(),
    page: z.coerce.number().int().positive().optional(),
    limit: z.coerce.number().int().positive().max(100).optional(),
  }),
});

export const adminUserStatusSchema = z.object({
  params: z.object({ id: idSchema }),
  body: z.object({
    status: z.enum(['ACTIVE', 'SUSPENDED']),
    reason: z.string().trim().max(500).optional(),
  }),
});
