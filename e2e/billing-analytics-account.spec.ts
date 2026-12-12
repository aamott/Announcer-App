/**
 * Billing / Analytics / Account console smoke coverage.
 *
 * Runs against the provisioned E2E owner like the other authenticated specs.
 * These are structural smoke checks — they assert the honest-data contracts
 * that do not depend on seeded billing state: no fake payment methods,
 * invoices, or projections; fixed analytics ranges; a narrow account page.
 */
import { test, expect, isConfigured } from './fixtures/auth.fixture.js';
import { clickRadioLabel } from './helpers/utils.js';

test.describe('Billing / Analytics / Account consoles', () => {
  // These tests need both a Supabase URL and anon key; skip when either is absent.
  test.skip(!isConfigured, 'Supabase not configured');

  test('billing renders the cost-control console without fabricated data', async ({
    authedPage,
  }) => {
    await authedPage.goto('/billing');
    await expect(authedPage.getByRole('heading', { name: 'Current period' })).toBeVisible({
      timeout: 15_000,
    });

    // Honest-data contract: nothing may fabricate payment methods, invoices,
    // or projections the API does not provide.
    await expect(authedPage.getByText(/Visa|Mastercard|••••/)).toHaveCount(0);
    await expect(authedPage.getByRole('heading', { name: 'Invoices' })).toHaveCount(0);
    await expect(authedPage.getByText(/[Pp]rojected/)).toHaveCount(0);

    // The console structure exists for any billing state.
    await expect(authedPage.getByRole('heading', { name: 'Usage this period' })).toBeVisible();
    await expect(authedPage.getByRole('heading', { name: 'Plan', level: 2 })).toBeVisible();
    await expect(authedPage.getByRole('heading', { name: 'Spending controls' })).toBeVisible();

    // Decision 4 (ruled): PAYG is postponed to 1.1 and simply is not visible —
    // no controls, no estimate rows, no copy. The spending-cap surface stays
    // because hard caps are the launch model; the hero cap block renders for
    // every tier and billing state.
    await expect(authedPage.getByText(/pay as you go/i)).toHaveCount(0);
    await expect(authedPage.getByRole('heading', { name: 'Spending cap' })).toBeVisible();
  });

  test('analytics defaults to 30D and syncs the range into the URL', async ({ authedPage }) => {
    await authedPage.goto('/analytics');
    const range30 = authedPage.getByRole('radio', { name: '30D' });
    await expect(range30).toBeChecked({ timeout: 15_000 });

    await clickRadioLabel(authedPage, '7D');
    await expect(authedPage).toHaveURL(/range=7d/);
    await expect(authedPage.getByRole('radio', { name: '7D' })).toBeChecked();

    // Reloading keeps the shared/deep-linked range.
    await authedPage.reload();
    await expect(authedPage.getByRole('radio', { name: '7D' })).toBeChecked({
      timeout: 15_000,
    });
  });

  test('account renders identity/security without a danger zone', async ({ authedPage }) => {
    await authedPage.goto('/account');
    await expect(authedPage.getByRole('heading', { name: 'Profile' })).toBeVisible({
      timeout: 15_000,
    });
    await expect(authedPage.getByRole('heading', { name: 'Sign-in & security' })).toBeVisible();
    await expect(authedPage.getByRole('link', { name: 'Reset password' })).toBeVisible();
    await expect(authedPage.getByText(/[Dd]elete account/)).toHaveCount(0);
    await expect(authedPage.getByText(/[Dd]anger zone/)).toHaveCount(0);
  });
});
