import { z } from 'zod';

const requiredReason = (label = 'Reason', min = 3, max = 1000) =>
  z
    .string()
    .trim()
    .min(min, `${label} must be at least ${min} characters`)
    .max(max, `${label} must be at most ${max} characters`);

export const moderationReasonSchema = z.object({
  reason: requiredReason(),
});

export const rejectReviewSchema = z.object({
  reason: requiredReason('Rejection reason', 2, 1000),
});

export const userStatusSchema = z
  .object({
    status: z.enum(['ACTIVE', 'SUSPENDED']),
    reason: z.string().trim().max(500, 'Reason must be at most 500 characters'),
  })
  .superRefine((data, ctx) => {
    if (data.status === 'SUSPENDED' && data.reason.length < 3) {
      ctx.addIssue({
        code: 'custom',
        path: ['reason'],
        message: 'Add a short reason for suspending this account (at least 3 characters).',
      });
    }
  });

export const approveSellerSchema = z.object({
  commissionRate: z
    .union([z.literal(''), z.coerce.number()])
    .transform((value) => (value === '' ? null : value))
    .refine((value) => value === null || (Number.isFinite(value) && value >= 0 && value <= 1), {
      message: 'Commission rate must be between 0 and 1 (for example, 0.1 = 10%).',
    }),
});

export const categorySchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Category name must be at least 2 characters')
    .max(80, 'Category name must be at most 80 characters'),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .max(80, 'Slug must be at most 80 characters')
    .refine(
      (value) => value === '' || /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value),
      'Slug must contain lowercase letters, numbers and hyphens',
    ),
  description: z
    .string()
    .trim()
    .max(1000, 'Description must be at most 1000 characters'),
  imageUrl: z
    .string()
    .trim()
    .refine(
      (value) => value === '' || /^https?:\/\/[^\s]+$/i.test(value),
      'Image URL must start with http:// or https://',
    ),
  parentId: z.string().trim(),
  isActive: z.boolean(),
  sortOrder: z.coerce
    .number({ invalid_type_error: 'Enter a valid sort order' })
    .int('Sort order must be a whole number')
    .min(0, 'Sort order must be 0 or more')
    .max(9999, 'Sort order must be at most 9999'),
});

export const refundCreateSchema = z.object({
  amount: z
    .union([z.literal(''), z.coerce.number()])
    .transform((value) => (value === '' ? null : value))
    .refine((value) => value === null || (Number.isFinite(value) && value > 0), {
      message: 'Refund amount must be greater than zero.',
    }),
  reason: requiredReason('Refund reason'),
});

export const reportUpdateSchema = z
  .object({
    status: z.enum(['OPEN', 'REVIEWING', 'RESOLVED', 'DISMISSED']),
    resolutionNote: z.string().trim().max(2000, 'Resolution note must be at most 2000 characters'),
  })
  .superRefine((data, ctx) => {
    if (['RESOLVED', 'DISMISSED'].includes(data.status) && data.resolutionNote.length < 3) {
      ctx.addIssue({
        code: 'custom',
        path: ['resolutionNote'],
        message: 'Add a short resolution note (at least 3 characters).',
      });
    }
  });

export const announcementSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, 'Title must be at least 3 characters')
    .max(120, 'Title must be at most 120 characters'),
  body: z
    .string()
    .trim()
    .min(3, 'Message must be at least 3 characters')
    .max(2000, 'Message must be at most 2000 characters'),
  audience: z.enum(['ALL', 'USER', 'SALESPERSON']),
});

export const optionalNoteSchema = z.object({
  note: z.string().trim().max(500, 'Note must be at most 500 characters'),
});
