/**
 * Critical Path 5 — Collaborator Invitation.
 *
 * Uses a pre-authenticated owner context and the Share dialog on the seeded
 * widget. The current backend can invite only an email that already belongs to
 * an AnnounceIt account, so the success path first creates a real invitee
 * account through the public signup flow. The invited row is removed afterward
 * to keep the seeded widget under its collaborator quota.
 */
import { test, expect, isConfigured, SEEDED_WIDGET_ID } from './fixtures/auth.fixture.js';
import { navigateToWidgetTab, uniqueEmail } from './helpers/utils.js';

test.describe('Critical Path 5 — Collaborator Invitation', () => {
  test.skip(!isConfigured, 'Supabase not configured');

  test('invites an existing-account collaborator and shows the pending row honestly', async ({
    authedPage: page,
    browser,
  }) => {
    const inviteEmail = uniqueEmail('collab');

    // The endpoint deliberately 404s for unknown email addresses. Create a real
    // account first rather than pretending token invitations already exist.
    const inviteeContext = await browser.newContext();
    try {
      const inviteePage = await inviteeContext.newPage();
      await inviteePage.goto('/signup');
      await inviteePage.locator('#displayName').fill('E2E Collaborator');
      await inviteePage.locator('#email').fill(inviteEmail);
      await inviteePage.locator('#password').fill('TestPassword123!');
      await inviteePage.locator('#confirm').fill('TestPassword123!');
      await inviteePage.getByRole('button', { name: /create account/i }).click();
      await expect(inviteePage).toHaveURL(/verify-email|overview/, { timeout: 15_000 });
    } finally {
      await inviteeContext.close();
    }

    await navigateToWidgetTab(page, SEEDED_WIDGET_ID, 'sharing');
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible({ timeout: 10_000 });

    // Least-privilege plain-language default, with no fabricated token controls.
    await expect(dialog.getByRole('combobox', { name: 'Role', exact: true })).toHaveValue(
      'announcement_manager',
    );
    await expect(dialog.getByRole('button', { name: /resend/i })).toHaveCount(0);
    await expect(dialog.getByRole('button', { name: /copy invite link/i })).toHaveCount(0);
    await expect(dialog.getByText(/expires/i)).toHaveCount(0);

    await dialog.getByRole('textbox', { name: 'Email address' }).fill(inviteEmail);
    await dialog.getByRole('button', { name: 'Invite', exact: true }).click();

    await expect(dialog.getByText(inviteEmail).first()).toBeVisible({ timeout: 10_000 });
    await expect(dialog.getByText(/Pending invitation/)).toBeVisible();

    // Cleanup through the existing remove endpoint so repeated runs do not consume seats.
    const invitedRow = dialog.locator('li').filter({ hasText: inviteEmail });
    await invitedRow.getByRole('button', { name: 'Remove', exact: true }).click();
    await invitedRow.getByRole('button', { name: 'Remove', exact: true }).click();
    await expect(dialog.getByText(inviteEmail)).toHaveCount(0);
  });

  test('shows the server limitation when the invitee has no account', async ({
    authedPage: page,
  }) => {
    const inviteEmail = uniqueEmail('no-account');

    await navigateToWidgetTab(page, SEEDED_WIDGET_ID, 'sharing');
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible({ timeout: 10_000 });

    await dialog.getByRole('textbox', { name: 'Email address' }).fill(inviteEmail);
    await dialog.getByRole('button', { name: 'Invite', exact: true }).click();

    await expect(dialog.getByText(/No AnnounceIt account was found for that email/)).toBeVisible({
      timeout: 10_000,
    });
    await expect(dialog.getByRole('textbox', { name: 'Email address' })).toHaveValue(inviteEmail);
  });
});
