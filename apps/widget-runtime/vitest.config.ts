import { configDefaults, defineConfig } from 'vitest/config';

// Default (offline) suite: pure router/response tests. Live Supabase integration
// tests are excluded here and run via `npm run verify:worker`.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    exclude: [...configDefaults.exclude, '**/dist/**', '**/*.integration.test.ts'],
  },
});
