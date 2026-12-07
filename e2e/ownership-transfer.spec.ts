/**
 * Critical Path 6 — Ownership Transfer (WP-17).
 *
 * Uses a pre-authenticated owner context to initiate an ownership transfer
 * on the seeded widget. This tests the UI flow — the actual transfer completes
 * via the API (covered by the `verify:auth` suite).
 *
 * Ownership transfer lives on the widget Settings page (`/widgets/:id/settings`)
 * as a dedicated confirmed dialog — moved out of the people list in
 * `plan:widget-settings-page`.
 *
 * NOTE: This spec only tests that the transfer UI is accessible and functional.
 * It does NOT complete the transfer (which would break other specs that depend
 * on the seeded owner); the dialog is dismissed instead.
 */
import { test, expect, isConfigured, SEEDED_WIDGET_ID } from './fixtures/auth.fixture.js';
import { navigateToWidgetTab } from './helpers/utils.js';

test.describe('Critical Path 6 — Ownership Transfer', () => {
  test.skip(!isConfigured, 'Supabase not configured');

  test('shows the transfer ownership flow in widget settings', async ({ authedPage: page }) => {
    await navigateToWidgetTab(page, SEEDED_WIDGET_ID, 'settings');

    // The Lifecycle & danger section is owner-only; the transfer row lives there.
    const transferButton = page.getByRole('button', { name: /transfer ownership/i });
    await expect(transferButton).toBeVisible({ timeout: 10_000 });

    // Opening the dialog presents the dedicated confirmed flow.
    await transferButton.click();
    const dialog = page.getByRole('alertdialog');
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText(/billing stays on your account/i);
  });

  test('ownership transfer dialog can be dismissed without transferring', async ({
    authedPage: page,
  }) => {
    await navigateToWidgetTab(page, SEEDED_WIDGET_ID, 'settings');

    const transferButton = page.getByRole('button', { name: /transfer ownership/i });
    await expect(transferButton).toBeVisible({ timeout: 10_000 });
    await transferButton.click();

    const dialog = page.getByRole('alertdialog');
    await expect(dialog).toBeVisible();

    // Cancel leaves ownership untouched and keeps the user on the settings page.
    await dialog.getByRole('button', { name: /cancel/i }).click();
    await expect(dialog).not.toBeVisible();
    await expect(page).toHaveURL(new RegExp(`widgets/${SEEDED_WIDGET_ID}/settings`));
  });
});
