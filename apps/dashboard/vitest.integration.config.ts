import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '../../');

// Auth integration suite: exercises the Supabase signup -> verify -> login
// critical path against the real (test) Supabase project. Requires
// SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY (+ anon key), loaded from the repo
// root .env. Skips automatically when those are absent. Run with
// `npm run verify:auth`.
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
