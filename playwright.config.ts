/**
 * Playwright configuration for AnnounceIt E2E tests (WP-17).
 *
 * Covers the 10 critical paths from `07_TESTING.MD`. Tests skip gracefully
 * when required env vars are missing (same pattern as the Vitest `verify:*`
 * suites). Chromium-only for Phase 1.
 */
import { defineConfig, devices } from '@playwright/test';

/** E2E tests require a live Supabase + running dev servers. */
const hasSupabase = Boolean(
  process.env['VITE_SUPABASE_URL'] && process.env['VITE_SUPABASE_ANON_KEY'],
);

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 1 : 0,
  workers: 1,
  reporter: process.env['CI'] ? 'github' : 'list',
  timeout: 30_000,

  use: {
    baseURL: 'http://localhost:5173',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },

  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],

  webServer: hasSupabase
    ? [
        {
          command: 'npm run dev:dashboard',
          port: 5173,
          reuseExistingServer: true,
          timeout: 30_000,
        },
        {
          command: 'npm run dev:api',
          port: 8787,
          reuseExistingServer: true,
          timeout: 30_000,
        },
      ]
    : undefined,
});
