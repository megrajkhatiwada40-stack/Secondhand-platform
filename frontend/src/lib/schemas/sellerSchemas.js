import { z } from 'zod';
import { httpUrlSchema, phoneSchema } from './authSchemas';

export const sellerProfileSchema = z.object({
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
  phone: phoneSchema,
  description: z.string().trim().max(2000, 'Description must be at most 2000 characters'),
  verificationDocuments: z
    .array(httpUrlSchema)
    .min(1, 'Add at least one verification document link')
    .max(10, 'You can add up to 10 verification documents'),
});

const priceField = z.coerce
  .number({ invalid_type_error: 'Enter a valid price' })
  .min(1, 'Price must be at least NPR 1')
  .max(99999999, 'Price is too large');

const optionalPriceField = z
  .union([z.literal(''), z.coerce.number()])
  .transform((value) => (value === '' ? null : value))
  .refine((value) => value === null || (Number.isFinite(value) && value >= 0), {
    message: 'Enter a valid original price',
  });

export const productSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(3, 'Title must be at least 3 characters')
      .max(150, 'Title must be at most 150 characters'),
    description: z
      .string()
      .trim()
      .min(10, 'Description must be at least 10 characters')
      .max(5000, 'Description must be at most 5000 characters'),
    categoryId: z.string().trim().min(1, 'Choose a category'),
    condition: z.enum(['LIKE_NEW', 'EXCELLENT', 'GOOD', 'FAIR']).refine(Boolean, {
      message: 'Choose a condition',
    }),
    price: priceField,
    originalPrice: optionalPriceField,
    brand: z.string().trim().max(80, 'Brand must be at most 80 characters'),
    model: z.string().trim().max(80, 'Model must be at most 80 characters'),
    location: z
      .string()
      .trim()
      .min(2, 'Location must be at least 2 characters')
      .max(120, 'Location must be at most 120 characters'),
    stock: z.coerce
      .number({ invalid_type_error: 'Enter a valid stock quantity' })
      .int('Stock must be a whole number')
      .min(1, 'Stock must be at least 1')
      .max(9999, 'Stock must be at most 9999'),
    negotiable: z.boolean(),
    images: z.array(z.string()).max(10, 'You can add up to 10 images'),
  })
  .superRefine((data, ctx) => {
    if (data.originalPrice != null && data.originalPrice < data.price) {
      ctx.addIssue({
        code: 'custom',
        message: 'Original price cannot be lower than the selling price',
        path: ['originalPrice'],
      });
    }
  });
