import { beforeEach, afterAll } from 'vitest';
import { loadTestEnv } from './env.js';

loadTestEnv();

const { default: prisma } = await import('../src/config/prisma.js');
const { resetDatabase } = await import('./helpers/db.js');

beforeEach(async () => {
  await resetDatabase(prisma);
});

afterAll(async () => {
  await prisma.$disconnect();
});
