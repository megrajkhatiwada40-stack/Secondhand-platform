import { z } from 'zod';

const PHONE_PATTERN = /^[0-9+\-\s()]{7,20}$/;

const optionalShortText = (max, label) =>
  z
    .string()
    .trim()
    .max(max, `${label} must be at most ${max} characters`)
    .optional()
    .or(z.literal(''));

export const addressSchema = z.object({
  label: z.string().trim().max(40, 'Label must be at most 40 characters'),
  fullName: z
    .string()
    .trim()
    .min(2, 'Full name must be at least 2 characters')
    .max(100, 'Full name must be at most 100 characters'),
  phone: z
    .string()
    .trim()
    .regex(PHONE_PATTERN, 'Enter a valid phone number (7–20 digits)'),
  line1: z
    .string()
    .trim()
    .min(3, 'Address line 1 must be at least 3 characters')
    .max(200, 'Address line 1 must be at most 200 characters'),
  line2: optionalShortText(200, 'Address line 2'),
  city: z
    .string()
    .trim()
    .min(2, 'City must be at least 2 characters')
    .max(100, 'City must be at most 100 characters'),
  state: optionalShortText(100, 'State'),
  postalCode: optionalShortText(20, 'Postal code'),
  country: z
    .string()
    .trim()
    .min(2, 'Country must be at least 2 characters')
    .max(80, 'Country must be at most 80 characters'),
  isDefault: z.boolean(),
});

export const cancelOrderSchema = z.object({
  reason: z.string().trim().max(500, 'Reason must be at most 500 characters'),
});

export const returnRequestSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(5, 'Tell us a little more about the return (at least 5 characters)')
    .max(1000, 'Reason must be at most 1000 characters'),
});

export const disputeSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(3, 'Describe the problem (at least 3 characters)')
    .max(1000, 'Reason must be at most 1000 characters'),
});

export const reviewSchema = z.object({
  rating: z.coerce
    .number({ invalid_type_error: 'Choose a rating from 1 to 5' })
    .int('Choose a rating from 1 to 5')
    .min(1, 'Choose a rating from 1 to 5')
    .max(5, 'Choose a rating from 1 to 5'),
  comment: z.string().trim().max(2000, 'Review must be at most 2000 characters'),
});

export const CHECKOUT_NOTES_MAX = 500;
export const MESSAGE_MAX = 4000;
