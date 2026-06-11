import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '../../');

// Live API integration: exercises billing endpoints against Stripe test mode +
// hosted Supabase. Requires the full .env. Uses ALLOW_DEV_AUTH so TEST_USER_ID
// can stand in for a real session.
export default defineConfig({
  root: here,
  test: {
    environment: 'node',
    env: loadEnv('test', repoRoot, ''),
    include: ['src/**/*.integration.test.ts'],
    testTimeout: 40_000,
    hookTimeout: 40_000,
  },
});
