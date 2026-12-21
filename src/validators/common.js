import { z } from 'zod';

export const idSchema = z.string().trim().min(1).max(64);

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email('A valid email address is required')
  .max(254);

export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password is too long')
  .regex(/[A-Za-z]/, 'Password must contain a letter')
  .regex(/[0-9]/, 'Password must contain a number');

export const phoneSchema = z
  .string()
  .trim()
  .regex(/^[0-9+\-\s()]{7,20}$/, 'Invalid phone number');

export const httpUrlSchema = z
  .string()
  .trim()
  .max(2048)
  .url('Must be a valid URL')
  .refine((value) => /^https?:\/\//i.test(value), 'URL must use http or https');

export const moneySchema = z.coerce
  .number()
  .finite()
  .positive('Amount must be greater than zero')
  .max(99_999_999, 'Amount is too large');

export const emptyToUndefined = (value) =>
  value === '' || value === null || value === undefined ? undefined : value;

export const optionalCoercedNumber = z.preprocess(
  emptyToUndefined,
  z.coerce.number().finite().optional()
);

export const optionalCoercedInt = z.preprocess(
  emptyToUndefined,
  z.coerce.number().int().optional()
);

export const booleanQuery = z.preprocess((value) => {
  if (value === '' || value === undefined || value === null) return undefined;
  if (value === true || value === 'true' || value === '1') return true;
  if (value === false || value === 'false' || value === '0') return false;
  return value;
}, z.boolean().optional());

export const paginationQuerySchema = z.object({
  page: optionalCoercedInt,
  limit: optionalCoercedInt,
});

export const trimmedString = (min, max, label = 'Field') =>
  z
    .string()
    .trim()
    .min(min, `${label} must be at least ${min} characters`)
    .max(max, `${label} must be at most ${max} characters`);
