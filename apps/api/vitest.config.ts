import { configDefaults, defineConfig } from 'vitest/config';

// Default (offline) suite: pure router tests. Live billing integration runs via
// `npm run verify:billing-api`.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    exclude: [...configDefaults.exclude, '**/dist/**', '**/*.integration.test.ts'],
  },
});
