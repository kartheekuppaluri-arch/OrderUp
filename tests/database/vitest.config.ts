import path from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  root: path.resolve(import.meta.dirname, '../..'),
  resolve: { alias: { '@': path.resolve(import.meta.dirname, '../../src') } },
  test: { globalSetup: ['tests/database/localStack.ts'], include: ['tests/database/**/*.test.ts'], testTimeout: 20_000, hookTimeout: 30_000 },
});
