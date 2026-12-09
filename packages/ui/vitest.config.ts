import { configDefaults, defineConfig } from 'vitest/config';

// Shared UI primitive tests need DOM semantics but not app-level browser plugins.
export default defineConfig({
  test: {
    environment: 'jsdom',
    exclude: [...configDefaults.exclude, '**/dist/**'],
  },
});
