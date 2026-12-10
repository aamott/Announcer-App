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
import { readE2eEnv, requireDevProject } from '../scripts/ensure-e2e-users.mjs';

/** Creates a confirmed invitee through the dev Auth admin API (test-only account). */
async function createConfirmedInvitee(email: string, password: string): Promise<string> {
  const env = readE2eEnv();
  if (!env) throw new Error('Missing .env.e2e for collaborator invitation setup.');
  const { url, serviceKey } = requireDevProject(env);
  const response = await fetch(`${url}/auth/v1/admin/users`, {
    method: 'POST',
    headers: {
      apikey: serviceKey,
      authorization: `Bearer ${serviceKey}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      email,
      password,
      email_confirm: true,
      user_metadata: { display_name: 'E2E Collaborator' },
    }),
  });
  const body = (await response.json().catch(() => null)) as { id?: string } | null;
  if (!response.ok || !body?.id) {
    throw new Error(`Could not create the confirmed E2E invitee (HTTP ${response.status}).`);
  }
  return body.id;
}

/** Best-effort Auth cleanup for the unique account created by this spec. */
async function deleteAuthUser(userId: string): Promise<void> {
  const env = readE2eEnv();
  if (!env) return;
  const { url, serviceKey } = requireDevProject(env);
  await fetch(`${url}/auth/v1/admin/users/${encodeURIComponent(userId)}`, {
    method: 'DELETE',
    headers: { apikey: serviceKey, authorization: `Bearer ${serviceKey}` },
  });
}

test.describe('Critical Path 5 — Collaborator Invitation', () => {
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
    const inviteeUserId = await createConfirmedInvitee(inviteEmail, inviteePassword);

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
