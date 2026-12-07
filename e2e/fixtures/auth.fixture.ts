/**
 * Logs into the dashboard as the dedicated owner provisioned by global setup.
 * Each test uses a fresh browser context, not auth state from a previous run.
 */
import { test as base, expect, type Page } from '@playwright/test';

/** Whether the E2E env is configured. */
export const isConfigured = Boolean(
  process.env['VITE_SUPABASE_URL'] && process.env['VITE_SUPABASE_ANON_KEY'],
);

/** Dev widget owned by the E2E owner; defaults to the historical seed ID. */
export const SEEDED_WIDGET_ID =
  process.env['E2E_WIDGET_ID'] || '10000000-0000-0000-0000-000000000001';

/** Signs in through the same dashboard form a real owner uses. */
async function signInAsOwner(page: Page): Promise<void> {
  const email = process.env['E2E_OWNER_EMAIL'];
  const password = process.env['E2E_OWNER_PASSWORD'];
  if (!email || !password) {
    throw new Error(
      'E2E owner credentials missing. Run node scripts/ensure-e2e-users.mjs for setup help.',
    );
  }

  await page.goto('/signin');
  await page.locator('#email').fill(email);
  await page.locator('#password').fill(password);
  await page.getByRole('button', { name: /sign in/i }).click();
  await expect(
    page,
    `E2E sign-in failed for ${email}. Check the sign-in form error, the dev Supabase project and E2E_OWNER_PASSWORD. Run node scripts/ensure-e2e-users.mjs to provision a missing account; it never resets existing passwords.`,
  ).toHaveURL(/\/(overview|widgets|content)(?:[/?#]|$)/, { timeout: 15_000 });
}

/** Extended test fixture with pre-authenticated page. */
export const test = base.extend<{ authedPage: Page }>({
  authedPage: async ({ page }, provide) => {
    await signInAsOwner(page);
    await provide(page);
  },
});

export { expect };
