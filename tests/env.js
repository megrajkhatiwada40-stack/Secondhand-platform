import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const CACHE_KEY = Symbol.for('hamro-naya-bazar.test-env');

/**
 * Loads base environment (.env) and optional test overrides (.env.test), then
 * forces NODE_ENV=test and points DATABASE_URL at TEST_DATABASE_URL.
 * Refuses to run tests against the same database as development.
 */
export function loadTestEnv() {
  if (globalThis[CACHE_KEY]) {
    return globalThis[CACHE_KEY];
  }

  const baseFile = path.join(ROOT, '.env');
  const parsedBase = fs.existsSync(baseFile)
    ? dotenv.parse(fs.readFileSync(baseFile))
    : {};
  const devDatabaseUrl = parsedBase.DATABASE_URL;

  dotenv.config({ path: baseFile });
  dotenv.config({ path: path.join(ROOT, '.env.test'), override: true });

  const testDatabaseUrl = process.env.TEST_DATABASE_URL;
  if (!testDatabaseUrl) {
    throw new Error(
      'TEST_DATABASE_URL must be configured in .env (or .env.test) before running tests.'
    );
  }
  if (devDatabaseUrl && testDatabaseUrl === devDatabaseUrl) {
    throw new Error(
      'TEST_DATABASE_URL must point to a separate test database, not the development database.'
    );
  }

  process.env.NODE_ENV = 'test';
  process.env.DATABASE_URL = testDatabaseUrl;
  const result = { testDatabaseUrl };
  globalThis[CACHE_KEY] = result;
  return result;
}

export default loadTestEnv;
