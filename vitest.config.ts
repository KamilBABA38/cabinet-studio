import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['packages/*/src/**/*.test.ts', 'apps/*/src/**/*.test.{ts,js}'],
    coverage: {
      // The app's React components are covered by the Playwright tests in e2e/.
      include: ['packages/*/src/**/*.ts', 'apps/studio/src/scene/**/*.ts'],
      exclude: ['**/*.test.ts'],
      reporter: ['text', 'html'],
      thresholds: { statements: 95, branches: 90, functions: 95, lines: 95 },
    },
  },
});
