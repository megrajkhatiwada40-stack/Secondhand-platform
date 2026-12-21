import bcrypt from 'bcryptjs';
import env from '../config/env.js';

export async function hashPassword(plain) {
  return bcrypt.hash(plain, env.BCRYPT_ROUNDS);
}

export async function verifyPassword(plain, hash) {
  if (!hash) return false;
  return bcrypt.compare(plain, hash);
}

/**
 * Constant-time-ish dummy comparison used to reduce user-enumeration timing
 * differences when an email does not exist.
 */
export async function dummyVerify() {
  await bcrypt.compare(
    'not-a-real-password',
    '$2b$12$C6UzMDM.H6dfI/f/IKcEeO7vB2v0i0m7jR5pQ1C1kM5Q5G5j1h3nO'
  );
}
