import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    environment: 'node',
    // Property tests (fast-check) can take a few seconds each.
    testTimeout: 20_000,
  },
});
