import { defineConfig, devices } from '@playwright/test';
import { E2E_ENV_PATH, readE2eEnv, requireDevProject } from './scripts/ensure-e2e-users.mjs';

const env = readE2eEnv();
// Global setup runs after Playwright starts its web servers. Guard here as well
// so neither server can start against an unapproved database.
const project = env && {
  ...requireDevProject(env),
  widgetId: env.E2E_WIDGET_ID,
  turnstileSiteKey: env.VITE_TURNSTILE_SITE_KEY || '',
};
const dashboardUrl = 'http://localhost:5173';
if (project) {
  process.env['VITE_SUPABASE_URL'] = project.url;
  process.env['VITE_SUPABASE_ANON_KEY'] = project.publicKey;
  process.env['VITE_WIDGET_RUNTIME_URL'] = 'http://localhost:8788';
  if (project.widgetId) process.env['E2E_WIDGET_ID'] = project.widgetId;
}

export default defineConfig({
  testDir: './e2e',
  globalSetup: './scripts/ensure-e2e-users.mjs',
  fullyParallel: false,
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 1 : 0,
  workers: 1,
  reporter: process.env['CI'] ? 'github' : 'list',
  timeout: 30_000,

  use: {
    baseURL: dashboardUrl,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },

  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],

  webServer: project
    ? [
        {
          command: 'npm run dev:dashboard',
          port: 5173,
          reuseExistingServer: false,
          timeout: 30_000,
          env: {
            VITE_SUPABASE_URL: project.url,
            VITE_SUPABASE_ANON_KEY: project.publicKey,
            VITE_API_BASE_URL: 'http://localhost:8787',
            VITE_WIDGET_RUNTIME_URL: 'http://localhost:8788',
            VITE_DEV_USER_ID: '',
            VITE_TURNSTILE_SITE_KEY: project.turnstileSiteKey,
          },
        },
        {
          // An explicit file replaces .dev.vars, which may point elsewhere.
          command: `npm run dev --workspace @announceit/api -- --env-file="${E2E_ENV_PATH}"`,
          port: 8787,
          reuseExistingServer: false,
          timeout: 30_000,
          env: {
            CLOUDFLARE_ENV: '',
            CLOUDFLARE_INCLUDE_PROCESS_ENV: 'false',
            CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV: 'true',
          },
        },
        {
          // Widget-rendering coverage exercises the real edge runtime, so keep it
          // on the same explicitly local Supabase project as the API and dashboard.
          command: `npm run dev --workspace @announceit/widget-runtime -- --env-file="${E2E_ENV_PATH}"`,
          port: 8788,
          reuseExistingServer: false,
          timeout: 30_000,
          env: {
            CLOUDFLARE_ENV: '',
            CLOUDFLARE_INCLUDE_PROCESS_ENV: 'false',
            CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV: 'true',
          },
        },
      ]
    : undefined,
});
