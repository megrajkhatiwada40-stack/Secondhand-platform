import { describe, expect, it } from 'vitest';
import {
  customerRegisterSchema,
  loginSchema,
  salespersonRegisterSchema,
} from '../lib/schemas/authSchemas';
import { changePasswordSchema, updateProfileSchema } from '../lib/schemas/profileSchemas';
import { productSchema, sellerProfileSchema } from '../lib/schemas/sellerSchemas';
import { canAccessPath, getHomePath } from '../lib/roles';
import { getFieldErrorMessage } from '../lib/forms';

describe('Authentication validation mirrors backend rules', () => {
  it('normalizes email and treats a blank optional phone as omitted', () => {
    const result = customerRegisterSchema.safeParse({
      fullName: 'Aarav Sharma',
      email: '  Aarav@Example.COM ',
      phone: '',
      password: 'Password123',
      confirmPassword: 'Password123',
    });

    expect(result.success).toBe(true);
    expect(result.data.email).toBe('aarav@example.com');
    expect(result.data.phone).toBeUndefined();
  });

  it('rejects weak passwords and mismatched confirmation', () => {
    const weak = customerRegisterSchema.safeParse({
      fullName: 'Aarav Sharma',
      email: 'aarav@example.com',
      phone: '',
      password: 'password',
      confirmPassword: 'password',
    });
    expect(weak.success).toBe(false);
    expect(weak.error.issues.some((issue) => issue.path.join('.') === 'password')).toBe(true);

    const mismatch = customerRegisterSchema.safeParse({
      fullName: 'Aarav Sharma',
      email: 'aarav@example.com',
      phone: '',
      password: 'Password123',
      confirmPassword: 'Password456',
    });
    expect(mismatch.success).toBe(false);
    expect(mismatch.error.issues[0].path).toEqual(['confirmPassword']);
  });

  it('requires only a non-empty password for login and validates email format', () => {
    expect(loginSchema.safeParse({ email: 'user@example.com', password: 'x' }).success).toBe(true);
    expect(loginSchema.safeParse({ email: 'not-an-email', password: 'x' }).success).toBe(false);
    expect(loginSchema.safeParse({ email: 'user@example.com', password: '' }).success).toBe(false);
  });

  it('requires salesperson store details and at least one http(s) verification document', () => {
    const base = {
      fullName: 'Sita Maharjan',
      email: 'sita@example.com',
      phone: '+9779822222222',
      businessName: 'Sita Books',
      businessAddress: 'New Road, Shop 12',
      city: 'Kathmandu',
      description: '',
      verificationDocuments: ['https://example.com/citizenship.jpg'],
      password: 'Password123',
      confirmPassword: 'Password123',
    };

    expect(salespersonRegisterSchema.safeParse(base).success).toBe(true);

    const noDocs = salespersonRegisterSchema.safeParse({ ...base, verificationDocuments: [] });
    expect(noDocs.success).toBe(false);
    expect(noDocs.error.issues.some((issue) => issue.path[0] === 'verificationDocuments')).toBe(true);

    const badProtocol = salespersonRegisterSchema.safeParse({
      ...base,
      verificationDocuments: ['ftp://example.com/citizenship.jpg'],
    });
    expect(badProtocol.success).toBe(false);

    const badPhone = salespersonRegisterSchema.safeParse({ ...base, phone: 'abc' });
    expect(badPhone.success).toBe(false);
  });
});

describe('Profile and seller validation', () => {
  it('validates profile fields and optional avatar removal', () => {
    expect(
      updateProfileSchema.safeParse({ fullName: 'Updated Name', phone: '', avatarUrl: '' }).success,
    ).toBe(true);
    expect(
      updateProfileSchema.safeParse({
        fullName: 'Updated Name',
        phone: '+9779800012345',
        avatarUrl: 'https://example.com/avatar.png',
      }).success,
    ).toBe(true);
    expect(
      updateProfileSchema.safeParse({ fullName: 'A', phone: '', avatarUrl: '' }).success,
    ).toBe(false);
    expect(
      updateProfileSchema.safeParse({ fullName: 'Valid Name', phone: '', avatarUrl: 'ftp://x' })
        .success,
    ).toBe(false);
  });

  it('requires a new password to differ and match confirmation', () => {
    const same = changePasswordSchema.safeParse({
      currentPassword: 'Password123',
      newPassword: 'Password123',
      confirmPassword: 'Password123',
    });
    expect(same.success).toBe(false);
    expect(same.error.issues.some((issue) => issue.path[0] === 'newPassword')).toBe(true);

    const mismatch = changePasswordSchema.safeParse({
      currentPassword: 'Password123',
      newPassword: 'NewPassword456',
      confirmPassword: 'Different456',
    });
    expect(mismatch.success).toBe(false);
    expect(mismatch.error.issues.some((issue) => issue.path[0] === 'confirmPassword')).toBe(true);

    expect(
      changePasswordSchema.safeParse({
        currentPassword: 'Password123',
        newPassword: 'NewPassword456',
        confirmPassword: 'NewPassword456',
      }).success,
    ).toBe(true);
  });

  it('validates seller profile details and documents', () => {
    const base = {
      businessName: 'Naya Bazar Books',
      businessAddress: 'New Road, Kathmandu',
      city: 'Kathmandu',
      phone: '+9779822222222',
      description: '',
      verificationDocuments: ['https://example.com/shop.jpg'],
    };
    expect(sellerProfileSchema.safeParse(base).success).toBe(true);
    expect(
      sellerProfileSchema.safeParse({ ...base, verificationDocuments: [] }).success,
    ).toBe(false);
    expect(sellerProfileSchema.safeParse({ ...base, city: 'K' }).success).toBe(false);
  });

  it('validates seller product listing details and pricing', () => {
    const base = {
      title: 'Vintage Camera',
      description: 'A well-kept film camera with a leather case and strap.',
      categoryId: 'category-1',
      condition: 'GOOD',
      price: '12000',
      originalPrice: '15000',
      brand: 'Canon',
      model: 'AE-1',
      location: 'Kathmandu',
      stock: '2',
      negotiable: true,
      images: ['https://example.com/camera.jpg'],
    };
    const parsed = productSchema.safeParse(base);
    expect(parsed.success).toBe(true);
    expect(parsed.data.price).toBe(12000);
    expect(parsed.data.stock).toBe(2);
    expect(productSchema.safeParse({ ...base, originalPrice: '' }).data.originalPrice).toBeNull();

    const cheapOriginal = productSchema.safeParse({ ...base, originalPrice: '9000' });
    expect(cheapOriginal.success).toBe(false);
    expect(cheapOriginal.error.issues[0].message).toBe(
      'Original price cannot be lower than the selling price',
    );
    expect(productSchema.safeParse({ ...base, title: 'Hi' }).success).toBe(false);
    expect(productSchema.safeParse({ ...base, categoryId: '' }).success).toBe(false);
    expect(productSchema.safeParse({ ...base, stock: 0 }).success).toBe(false);
    expect(productSchema.safeParse({ ...base, images: Array(11).fill('https://example.com/x.jpg') }).success).toBe(false);
  });
});

describe('Role routing helpers and nested field errors', () => {
  it('maps roles to home paths and protects role-only paths', () => {
    expect(getHomePath('USER')).toBe('/account');
    expect(getHomePath('SALESPERSON')).toBe('/seller');
    expect(getHomePath('ADMIN')).toBe('/admin');

    expect(canAccessPath('/admin', 'ADMIN')).toBe(true);
    expect(canAccessPath('/admin/users', 'USER')).toBe(false);
    expect(canAccessPath('/seller', 'SALESPERSON')).toBe(true);
    expect(canAccessPath('/seller', 'ADMIN')).toBe(false);
    expect(canAccessPath('/account', 'USER')).toBe(true);
  });

  it('finds the first nested or root validation message', () => {
    expect(getFieldErrorMessage({ message: 'Root error' })).toBe('Root error');
    expect(
      getFieldErrorMessage([{ message: 'First item is invalid' }, { message: 'Second' }]),
    ).toBe('First item is invalid');
    expect(getFieldErrorMessage({ root: { message: 'Array error' } })).toBe('Array error');
    expect(getFieldErrorMessage(undefined)).toBeUndefined();
  });
});
