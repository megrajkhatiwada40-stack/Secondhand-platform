import { defineConfig } from 'vitest/config';
import { loadTestEnv } from './tests/env.js';

loadTestEnv();

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.js'],
    globals: true,
    setupFiles: ['./tests/setup.js'],
    globalSetup: ['./tests/global-setup.js'],
    fileParallelism: false,
    testTimeout: 45000,
    hookTimeout: 60000,
    restoreMocks: true,
  },
});
