/**
 * Critical Path 5 — Collaborator Invitation.
 *
 * Uses a pre-authenticated owner context and the Share dialog on the seeded
 * widget. The current backend can invite only an email that already belongs to
 * an AnnounceIt account, so the success path creates a confirmed test-only
 * invitee through the dev Auth admin API, then exercises the share deep-link
 * acceptance journey in a real browser context. The invited row is removed
 * afterward to keep the seeded widget under its collaborator quota.
 */
import { test, expect, isConfigured, SEEDED_WIDGET_ID } from './fixtures/auth.fixture.js';
import { navigateToWidgetTab, uniqueEmail } from './helpers/utils.js';
import { createConfirmedTestUser, deleteAuthUser } from './helpers/auth-admin.js';

test.describe('Critical Path 5 — Collaborator Invitation', () => {
  // These tests need both a Supabase URL and anon key; skip when either is absent.
  test.skip(!isConfigured, 'Supabase not configured');

  test('invites an existing-account collaborator who can accept through the share deep link', async ({
    authedPage: page,
    browser,
  }) => {
    const inviteEmail = uniqueEmail('collab');
    const inviteePassword = 'TestPassword123!';
    // The endpoint deliberately 404s for unknown email addresses. Create a
    // confirmed test-only account through the dev admin API so the invitee can
    // sign in immediately; the public signup journey is covered separately.
    const inviteeUserId = await createConfirmedTestUser(
      inviteEmail,
      inviteePassword,
      'E2E Collaborator',
    );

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

    // Regression coverage for the emailed `/widgets/:id?share=1` path: before
    // acceptance RLS correctly hides the widget row, but the sharing sheet must
    // still open so the invitee can activate access instead of hitting a dead
    // "Widget unavailable" page.
    const inviteeContext = await browser.newContext();
    try {
      const inviteePage = await inviteeContext.newPage();
      await inviteePage.goto('/signin');
      await inviteePage.locator('#email').fill(inviteEmail);
      await inviteePage.locator('#password').fill(inviteePassword);
      await inviteePage.getByRole('button', { name: /sign in/i }).click();
      await expect(inviteePage).toHaveURL(/overview|widgets|content/, { timeout: 15_000 });

      await inviteePage.goto(`/widgets/${SEEDED_WIDGET_ID}?share=1`);
      const inviteeDialog = inviteePage.getByRole('dialog', { name: /share/i });
      await expect(inviteeDialog).toBeVisible({ timeout: 10_000 });
      await expect(inviteeDialog.getByText(/You have a pending invitation/)).toBeVisible();
      await inviteeDialog.getByRole('button', { name: 'Accept invitation' }).click();
      await expect(inviteeDialog.getByText(/Invitation accepted/)).toBeVisible({ timeout: 10_000 });
      await inviteeDialog.getByRole('button', { name: 'Close sharing' }).click();
      await expect(inviteeDialog).toBeHidden({ timeout: 10_000 });

      await expect(
        inviteePage.getByRole('heading', { name: 'Main Website Announcements', exact: true }),
      ).toBeVisible({ timeout: 10_000 });
    } finally {
      await inviteeContext.close();
    }

    // Cleanup through the existing remove endpoint so repeated runs do not consume seats.
    const invitedRow = dialog.locator('li').filter({ hasText: inviteEmail });
    await invitedRow.getByRole('button', { name: 'Remove', exact: true }).click();
    await invitedRow.getByRole('button', { name: 'Remove', exact: true }).click();
    await expect(dialog.getByText(inviteEmail)).toHaveCount(0);
    await deleteAuthUser(inviteeUserId);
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
