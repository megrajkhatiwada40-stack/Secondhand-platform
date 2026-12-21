import { z } from 'zod';
import { isValidHttpUrl, passwordSchema } from './authSchemas';

const PHONE_PATTERN = /^[0-9+\-\s()]{7,20}$/;

export const updateProfileSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, 'Full name must be at least 2 characters')
    .max(100, 'Full name must be at most 100 characters'),
  phone: z
    .string()
    .trim()
    .refine((value) => !value || PHONE_PATTERN.test(value), 'Enter a valid phone number (7–20 digits)'),
  avatarUrl: z
    .string()
    .trim()
    .refine(
      (value) => !value || isValidHttpUrl(value),
      'Enter a valid image URL starting with http:// or https://',
    ),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required').max(128),
    newPassword: passwordSchema,
    confirmPassword: z.string().min(1, 'Please confirm your new password'),
  })
  .refine((data) => data.newPassword !== data.currentPassword, {
    message: 'New password must be different from your current password',
    path: ['newPassword'],
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });
