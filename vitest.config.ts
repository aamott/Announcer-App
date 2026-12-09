import { defineConfig } from 'vitest/config';

/**
 * Vitest projects aggregate the test suites across all packages and apps.
 * Referenced project configs do not inherit test options from this root file,
 * so each package/app config owns its environment, plugins, and dist exclusion.
 */
export default defineConfig({
  test: {
    projects: ['packages/*', 'apps/dashboard', 'apps/admin', 'apps/widget-runtime', 'apps/api'],
  },
});
