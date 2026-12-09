import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { loadEnv } from 'vite';
import { configDefaults, defineConfig } from 'vitest/config';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '../../');

// Default (offline) suite: pure billing + harness tests. The Stripe integration
// test is excluded here so `npm run test:run` stays fast and offline-safe; run it
// explicitly with `npm run verify:payg`.
export default defineConfig({
  test: {
    environment: 'node',
    env: loadEnv('test', repoRoot, ''),
    exclude: [...configDefaults.exclude, '**/dist/**', '**/*.integration.test.ts'],
  },
});
