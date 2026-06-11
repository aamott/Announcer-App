import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '../../');

// Integration suite: runs the Stripe (test-mode) PAYG verification. Requires
// STRIPE_SECRET_KEY (loaded from the repo-root .env). Hits the live Stripe test
// API and creates test-mode objects only.
export default defineConfig({
  root: here,
  test: {
    environment: 'node',
    env: loadEnv('test', repoRoot, ''),
    include: ['src/**/*.integration.test.ts'],
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
