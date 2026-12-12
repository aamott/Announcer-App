/**
 * Critical Path 1 — User Signup (WP-17).
 *
 * Navigates to /signup, fills the registration form with a unique email,
 * and verifies the user reaches the "verify your email" state.
 *
 * Full signup→verify→login is covered by the `verify:auth` integration suite;
 * this spec validates the browser-side form flow.
 */
import { test, expect } from '@playwright/test';
import { isConfigured } from './fixtures/auth.fixture.js';
import { uniqueEmail } from './helpers/utils.js';

test.describe('Critical Path 1 — User Signup', () => {
  // These tests need both a Supabase URL and anon key; skip when either is absent.
  test.skip(!isConfigured, 'Supabase not configured');

  test('fills signup form and reaches email verification', async ({ page }) => {
    const email = uniqueEmail('signup');

    await page.goto('/signup');
    await expect(page.getByRole('heading', { name: /create.*account|sign.*up/i })).toBeVisible();

    // Fill the form.
    await page.locator('#displayName').fill('E2E Test User');
    await page.locator('#email').fill(email);
    await page.locator('#password').fill('TestPassword123!');
    await page.locator('#confirm').fill('TestPassword123!');

    // Submit.
    await page.getByRole('button', { name: /create account/i }).click();

    // Should redirect to verify-email page or show verification message.
    await expect(page).toHaveURL(/verify-email/, { timeout: 15_000 });
    await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
  });

  test('shows validation error for mismatched passwords', async ({ page }) => {
    await page.goto('/signup');

    await page.locator('#email').fill(uniqueEmail('mismatch'));
    await page.locator('#password').fill('TestPassword123!');
    await page.locator('#confirm').fill('DifferentPassword456!');

    await page.getByRole('button', { name: /create account/i }).click();

    // Client-side validation keeps the values local and focuses the invalid field.
    await expect(page).toHaveURL(/signup/);
    await expect(page.getByText('Passwords do not match.')).toBeVisible();
    await expect(page.locator('#confirm')).toBeFocused();
  });
});
