/* eslint-disable react-hooks/rules-of-hooks -- Playwright fixture, not React. */
/**
 * Shared Playwright fixture that provides a pre-authenticated browser context.
 *
 * Uses the seeded owner user from `seed.sql` by signing in via the dashboard
 * sign-in form. The authenticated storage state is cached to
 * `e2e/.auth/owner.json` so subsequent specs skip the login ceremony.
 *
 * When Supabase env vars are missing, all specs using this fixture will skip.
 */
import { test as base, expect, type Page } from '@playwright/test';
import path from 'node:path';

const STORAGE_STATE_DIR = path.join(import.meta.dirname, '..', '.auth');
const OWNER_STATE = path.join(STORAGE_STATE_DIR, 'owner.json');

/** Whether the E2E env is configured. */
export const isConfigured = Boolean(
  process.env['VITE_SUPABASE_URL'] && process.env['VITE_SUPABASE_ANON_KEY'],
);

/** Seeded test credentials (must match seed.sql + Supabase Auth). */
export const OWNER_EMAIL = process.env['E2E_OWNER_EMAIL'] ?? 'owner@example.com';
export const OWNER_PASSWORD = process.env['E2E_OWNER_PASSWORD'] ?? 'TestPassword123!';
export const EDITOR_EMAIL = process.env['E2E_EDITOR_EMAIL'] ?? 'editor@example.com';

/** Seeded widget ID from seed.sql. */
export const SEEDED_WIDGET_ID = '10000000-0000-0000-0000-000000000001';

/**
 * Signs in as the seeded owner user via the dashboard sign-in form.
 * Saves the browser storage state for reuse.
 */
async function signInAsOwner(page: Page): Promise<void> {
  await page.goto('/signin');
  await page.locator('#email').fill(OWNER_EMAIL);
  await page.locator('#password').fill(OWNER_PASSWORD);
  await page.getByRole('button', { name: /sign in/i }).click();
  // Wait for redirect to authenticated area.
  await expect(page).toHaveURL(/\/(overview|widgets|content)/, { timeout: 15_000 });
  await page.context().storageState({ path: OWNER_STATE });
}

/** Extended test fixture with pre-authenticated page. */
export const test = base.extend<{ authedPage: Page }>({
  authedPage: async ({ browser }, use) => {
    let context;
    try {
      // Try reusing cached auth state.
      context = await browser.newContext({ storageState: OWNER_STATE });
    } catch {
      // First run or state expired — sign in fresh.
      context = await browser.newContext();
      const page = await context.newPage();
      await signInAsOwner(page);
      await page.close();
      // Re-create context with the saved state.
      await context.close();
      context = await browser.newContext({ storageState: OWNER_STATE });
    }
    const page = await context.newPage();
    await use(page);
    await context.close();
  },
});

export { expect };
