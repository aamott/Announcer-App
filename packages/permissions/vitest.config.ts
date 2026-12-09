import { configDefaults, defineConfig } from 'vitest/config';

// TypeScript emits compiled test copies into dist; collect only the source suite.
export default defineConfig({
  test: {
    exclude: [...configDefaults.exclude, '**/dist/**'],
  },
});
