import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '../../');

// Integration suite: optionally exercises the live Resend transport. The test
// SKIPS cleanly when RESEND_API_KEY / EMAIL_FROM are unset, so this is safe to run
// without credentials. When set, it sends through the real Resend API.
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
