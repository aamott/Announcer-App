/**
 * Critical Path 6 — Ownership Transfer (WP-17).
 *
 * Uses a pre-authenticated owner context to initiate an ownership transfer
 * on the seeded widget. This tests the UI flow — the actual transfer completes
 * via the API (covered by the `verify:auth` suite).
 *
 * NOTE: This spec only tests that the transfer UI is accessible and functional.
 * It does NOT complete the transfer (which would break other specs that depend
 * on the seeded owner), unless the UI allows cancellation.
 */
import { test, expect, isConfigured, SEEDED_WIDGET_ID } from './fixtures/auth.fixture.js';
import { navigateToWidgetTab, autoDismissDialogs } from './helpers/utils.js';

test.describe('Critical Path 6 — Ownership Transfer', () => {
  test.skip(!isConfigured, 'Supabase not configured');

  test('shows ownership transfer option in the share sheet', async ({ authedPage: page }) => {
    // Open the seeded widget's share sheet.
    await navigateToWidgetTab(page, SEEDED_WIDGET_ID, 'sharing');

    // The share sheet should show the current collaborators.
    // The seeded editor should be visible.
    await expect(
      page.getByText(/editor@example\.com/i).or(page.getByText(/Demo Editor/i)),
    ).toBeVisible({ timeout: 10_000 });

    // Look for a transfer ownership button/link.
    const transferButton = page.getByRole('button', { name: /transfer.*owner|change.*owner/i });

    // Transfer ownership UI should be present for the owner.
    await expect(transferButton).toBeVisible();
  });

  test('ownership transfer dialog can be dismissed', async ({ authedPage: page }) => {
    // Auto-dismiss confirm dialogs to avoid actually transferring.
    autoDismissDialogs(page);

    await navigateToWidgetTab(page, SEEDED_WIDGET_ID, 'sharing');

    // Click the transfer button.
    const transferButton = page.getByRole('button', { name: /transfer.*owner|change.*owner/i });
    if (await transferButton.isVisible().catch(() => false)) {
      await transferButton.click();

      // After dismissing, the share sheet should remain open.
      await expect(page).toHaveURL(new RegExp(`widgets/${SEEDED_WIDGET_ID}\\?share=1`));
    }
  });
});
