import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['projects/core/src/**/*.spec.ts'],
    environment: 'node',
  },
});
