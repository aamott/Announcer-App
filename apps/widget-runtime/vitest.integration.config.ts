import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '../../');

// Integration suite: exercises the live Supabase widget runtime pipeline.
// Requires SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, TEST_WIDGET_ID (from .env).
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
