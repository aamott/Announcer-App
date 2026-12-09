import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { loadEnv } from 'vite';
import { configDefaults, defineConfig } from 'vitest/config';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '../../');

// Default (offline) suite: pure template unit tests + orchestration tests with the
// transport and notification store MOCKED/injected. The live Resend integration
// test is excluded here so `npm run test:run` stays fast and offline-safe; run it
// explicitly with `npm run verify:email` (skips when RESEND_API_KEY is unset).
export default defineConfig({
  test: {
    environment: 'node',
    env: loadEnv('test', repoRoot, ''),
    exclude: [...configDefaults.exclude, '**/dist/**', '**/*.integration.test.ts'],
  },
});
