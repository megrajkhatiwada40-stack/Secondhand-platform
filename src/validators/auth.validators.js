import { z } from 'zod';
import {
  emailSchema,
  httpUrlSchema,
  passwordSchema,
  phoneSchema,
  trimmedString,
} from './common.js';

export const registerSchema = z.object({
  body: z.object({
    email: emailSchema,
    password: passwordSchema,
    fullName: trimmedString(2, 100, 'Full name'),
    phone: z.preprocess(
      (v) => (v === '' || v === null ? undefined : v),
      phoneSchema.optional()
    ),
  }),
});

export const salespersonRegisterSchema = z.object({
  body: z.object({
    email: emailSchema,
    password: passwordSchema,
    fullName: trimmedString(2, 100, 'Full name'),
    phone: phoneSchema,
    businessName: trimmedString(2, 150, 'Business name'),
    businessAddress: trimmedString(5, 255, 'Business address'),
    city: trimmedString(2, 100, 'City'),
    description: z.string().trim().max(2000).optional(),
    verificationDocuments: z
      .array(httpUrlSchema)
      .min(1, 'At least one verification document is required')
      .max(10),
  }),
});

export const loginSchema = z.object({
  body: z.object({
    email: emailSchema,
    password: z.string().min(1, 'Password is required').max(128),
  }),
});

export const refreshSchema = z.object({
  body: z
    .object({
      refreshToken: z.string().min(10).max(4096).optional(),
    })
    .optional()
    .default({}),
});

export const updateProfileSchema = z.object({
  body: z
    .object({
      fullName: trimmedString(2, 100, 'Full name').optional(),
      phone: z
        .preprocess((v) => (v === '' || v === null ? undefined : v), phoneSchema.optional())
        .nullable()
        .optional(),
      avatarUrl: z
        .union([httpUrlSchema, z.null()])
        .optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
      message: 'At least one field must be provided',
    }),
});

export const changePasswordSchema = z.object({
  body: z.object({
    currentPassword: z.string().min(1).max(128),
    newPassword: passwordSchema,
  }),
});

export const updateSalespersonProfileSchema = z.object({
  body: z
    .object({
      businessName: trimmedString(2, 150, 'Business name').optional(),
      businessAddress: trimmedString(5, 255, 'Business address').optional(),
      city: trimmedString(2, 100, 'City').optional(),
      description: z.string().trim().max(2000).nullable().optional(),
      phone: phoneSchema.optional(),
      verificationDocuments: z.array(httpUrlSchema).min(1).max(10).optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
      message: 'At least one field must be provided',
    }),
});
