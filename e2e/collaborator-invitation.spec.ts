/**
 * Critical Path 5 — Collaborator Invitation (WP-17).
 *
 * Uses a pre-authenticated owner context to invite a collaborator on the
 * seeded widget via the Sharing tab and verifies the invitation appears.
 */
import { test, expect, isConfigured, SEEDED_WIDGET_ID } from './fixtures/auth.fixture.js';
import { navigateToWidgetTab, uniqueEmail } from './helpers/utils.js';

test.describe('Critical Path 5 — Collaborator Invitation', () => {
  test.skip(!isConfigured, 'Supabase not configured');

  test('invites a collaborator and sees them in the sharing list', async ({
    authedPage: page,
  }) => {
    const inviteEmail = uniqueEmail('collab');

    // Navigate to the seeded widget's sharing tab.
    await navigateToWidgetTab(page, SEEDED_WIDGET_ID, 'sharing');

    // Find the invite form — look for an email input and invite button.
    const emailInput = page
      .getByRole('textbox', { name: /email/i })
      .or(page.locator('input[type="email"]').first())
      .or(page.locator('input[placeholder*="email" i]'));
    await emailInput.fill(inviteEmail);

    // Select a role if a selector is present (default is fine).
    const roleSelect = page.getByRole('combobox', { name: /role/i });
    if (await roleSelect.isVisible().catch(() => false)) {
      await roleSelect.selectOption('editor');
    }

    // Click invite.
    await page.getByRole('button', { name: /invite|send/i }).click();

    // Verify the invitation appears (may show as pending or invited).
    await expect(
      page
        .getByText(inviteEmail)
        .or(page.getByText(/invited|pending/i)),
    ).toBeVisible({ timeout: 10_000 });
  });
});
