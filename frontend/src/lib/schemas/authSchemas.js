import { z } from 'zod';

const PHONE_PATTERN = /^[0-9+\-\s()]{7,20}$/;

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email('Enter a valid email address')
  .max(254, 'Email address is too long');

export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password is too long')
  .regex(/[A-Za-z]/, 'Password must include a letter')
  .regex(/[0-9]/, 'Password must include a number');

export const phoneSchema = z
  .string()
  .trim()
  .regex(PHONE_PATTERN, 'Enter a valid phone number (7–20 digits)');

const optionalPhoneSchema = z
  .string()
  .trim()
  .optional()
  .refine((value) => !value || PHONE_PATTERN.test(value), 'Enter a valid phone number (7–20 digits)')
  .transform((value) => value || undefined);

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Password is required').max(128, 'Password is too long'),
});

export const customerRegisterSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, 'Full name must be at least 2 characters')
      .max(100, 'Full name must be at most 100 characters'),
    email: emailSchema,
    phone: optionalPhoneSchema,
    password: passwordSchema,
    confirmPassword: z.string().min(1, 'Please confirm your password'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export function isValidHttpUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

export const httpUrlSchema = z
  .string()
  .trim()
  .max(2048, 'URL is too long')
  .refine((value) => isValidHttpUrl(value), 'Enter a valid URL starting with http:// or https://');

export const salespersonRegisterSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, 'Full name must be at least 2 characters')
      .max(100, 'Full name must be at most 100 characters'),
    email: emailSchema,
    phone: phoneSchema,
    businessName: z
      .string()
      .trim()
      .min(2, 'Business name must be at least 2 characters')
      .max(150, 'Business name must be at most 150 characters'),
    businessAddress: z
      .string()
      .trim()
      .min(5, 'Business address must be at least 5 characters')
      .max(255, 'Business address must be at most 255 characters'),
    city: z
      .string()
      .trim()
      .min(2, 'City must be at least 2 characters')
      .max(100, 'City must be at most 100 characters'),
    description: z.string().trim().max(2000, 'Description must be at most 2000 characters').optional(),
    verificationDocuments: z
      .array(httpUrlSchema)
      .min(1, 'Add at least one verification document link')
      .max(10, 'You can add up to 10 verification documents'),
    password: passwordSchema,
    confirmPassword: z.string().min(1, 'Please confirm your password'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });
