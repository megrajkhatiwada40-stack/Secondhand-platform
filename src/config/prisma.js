import { PrismaClient } from '@prisma/client';
import env from './env.js';

const globalForPrisma = globalThis;

export const prisma =
  globalForPrisma.__hamroPrisma ||
  new PrismaClient({
    log: env.isProduction ? ['warn', 'error'] : ['warn', 'error'],
  });

if (!env.isProduction) {
  globalForPrisma.__hamroPrisma = prisma;
}

export default prisma;
