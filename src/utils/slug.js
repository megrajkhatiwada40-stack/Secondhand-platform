import crypto from 'node:crypto';

export function slugify(text) {
  return String(text || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

export function uniqueSlug(text, prefix = 'item') {
  const base = slugify(text) || prefix;
  return `${base}-${crypto.randomBytes(4).toString('hex')}`;
}

export function makeOrderNumber() {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  const suffix = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `HNB-${y}${m}${d}-${suffix}`;
}

export function randomReference(prefix = 'REF') {
  return `${prefix}-${crypto.randomBytes(8).toString('hex').toUpperCase()}`;
}
