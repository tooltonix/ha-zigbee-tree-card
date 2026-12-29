import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['test/unit/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/model/**/*.ts', 'src/sources/**/*.ts', 'src/config.ts'],
      thresholds: { branches: 95 },
    },
  },
});
