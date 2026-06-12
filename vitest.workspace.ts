/**
 * Vitest workspace aggregates the test projects across all packages and apps.
 * Each package/app may define its own vitest config; this file wires them together
 * so `npm run test` runs the entire suite.
 */
import { defineWorkspace } from 'vitest/config';

export default defineWorkspace([
  'packages/*',
  'apps/dashboard',
  'apps/admin',
  'apps/widget-runtime',
  'apps/api',
]);
