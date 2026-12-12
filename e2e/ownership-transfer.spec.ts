/**
 * Critical Path 6 — Ownership Transfer (WP-17).
 *
 * The seeded-widget tests prove the owner can open and dismiss the dedicated
 * confirmed flow without mutating shared fixtures. The successful-path test uses
 * a fully disposable owner, recipient, and widget so the browser can complete a
 * real transfer and both users' resulting access scopes can be verified.
 *
 * Ownership transfer lives on the widget Settings page (`/widgets/:id/settings`)
 * as a dedicated confirmed dialog — moved out of the people list in
 * `plan:widget-settings-page`. Atomic persistence, quota enforcement, and direct
 * RPC privileges are covered by `apps/api/src/ownership-transfer.integration.test.ts`.
 */
import type { Page } from '@playwright/test';
import { test, expect, isConfigured, SEEDED_WIDGET_ID } from './fixtures/auth.fixture.js';
import { navigateToWidgetTab, uniqueEmail, uniqueWidgetName } from './helpers/utils.js';
import {
  createConfirmedTestUser,
  deleteAuthUser,
  e2eServiceContext,
} from './helpers/auth-admin.js';

/** Signs a disposable user in through the real dashboard form. */
async function signIn(page: Page, email: string, password: string): Promise<void> {
  await page.goto('/signin');
  await page.locator('#email').fill(email);
  await page.locator('#password').fill(password);
  await page.getByRole('button', { name: /sign in/i }).click();
  await expect(page).toHaveURL(/\/(overview|widgets|content)(?:[/?#]|$)/, { timeout: 15_000 });
}

/** Creates an isolated widget through service-role REST; the browser only performs the transfer. */
async function createDisposableWidget(ownerId: string, name: string): Promise<string> {
  const { url, headers } = e2eServiceContext();
  const response = await fetch(`${url}/rest/v1/widgets`, {
    method: 'POST',
    headers: { ...headers, Prefer: 'return=representation' },
    body: JSON.stringify({ owner_id: ownerId, type: 'announcement', name }),
  });
  const rows = (await response.json().catch(() => null)) as { id?: string }[] | null;
  if (!response.ok || !rows?.[0]?.id) {
    throw new Error(`Could not create the disposable ownership widget (HTTP ${response.status}).`);
  }
  return rows[0].id;
}

/** Seeds the target as an already-active member, the only eligible ownership recipient. */
async function addAcceptedEditor(widgetId: string, userId: string): Promise<void> {
  const { url, headers } = e2eServiceContext();
  const response = await fetch(`${url}/rest/v1/widget_collaborators`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      widget_id: widgetId,
      user_id: userId,
      role: 'editor',
      accepted: true,
      accepted_at: new Date().toISOString(),
    }),
  });
  if (!response.ok) {
    throw new Error(`Could not seed the disposable ownership member (HTTP ${response.status}).`);
  }
}

/** Reads persisted ownership facts for the post-transfer invariant assertion. */
async function readOwnershipState(widgetId: string): Promise<{
  readonly ownerId: string;
  readonly collaborators: { user_id: string; role: string; accepted: boolean }[];
  readonly transferAudits: unknown[];
}> {
  const { url, headers } = e2eServiceContext();
  const [widgetRes, collaboratorRes, auditRes] = await Promise.all([
    fetch(`${url}/rest/v1/widgets?id=eq.${widgetId}&select=owner_id`, { headers }),
    fetch(
      `${url}/rest/v1/widget_collaborators?widget_id=eq.${widgetId}&select=user_id,role,accepted`,
      { headers },
    ),
    fetch(
      `${url}/rest/v1/audit_logs?widget_id=eq.${widgetId}&action=eq.ownership.transferred&select=id`,
      { headers },
    ),
  ]);
  if (!widgetRes.ok || !collaboratorRes.ok || !auditRes.ok) {
    throw new Error('Could not read the disposable ownership invariant state.');
  }
  const widgets = (await widgetRes.json()) as { owner_id: string }[];
  return {
    ownerId: widgets[0]?.owner_id ?? '',
    collaborators: (await collaboratorRes.json()) as {
      user_id: string;
      role: string;
      accepted: boolean;
    }[],
    transferAudits: (await auditRes.json()) as unknown[],
  };
}

test.describe('Critical Path 6 — Ownership Transfer', () => {
  // These tests need both a Supabase URL and anon key; skip when either is absent.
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
    await expect(dialog).toContainText(/future usage billing for this widget moves/i);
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

  test('completes a transfer for a disposable widget and rescopes both users', async ({
    browser,
  }) => {
    const password = 'TestPassword123!';
    const ownerEmail = uniqueEmail('transfer-owner');
    const targetEmail = uniqueEmail('transfer-target');
    let ownerId: string | null = null;
    let targetId: string | null = null;
    let widgetId: string | null = null;
    const ownerContext = await browser.newContext();
    const targetContext = await browser.newContext();

    try {
      ownerId = await createConfirmedTestUser(ownerEmail, password, 'Transfer Owner');
      targetId = await createConfirmedTestUser(targetEmail, password, 'Transfer Target');
      widgetId = await createDisposableWidget(ownerId, uniqueWidgetName('Transfer Widget'));
      await addAcceptedEditor(widgetId, targetId);

      const ownerPage = await ownerContext.newPage();
      await signIn(ownerPage, ownerEmail, password);
      await ownerPage.goto(`/widgets/${widgetId}/settings`);
      await ownerPage.getByRole('button', { name: 'Transfer ownership…' }).click();

      const dialog = ownerPage.getByRole('alertdialog');
      await expect(dialog).toBeVisible({ timeout: 10_000 });
      await dialog.getByLabel('New owner').selectOption(targetId);
      await dialog.getByRole('button', { name: 'Transfer ownership', exact: true }).click();

      // The prior owner remains on the page as an editor: success is visible,
      // while the owner-only lifecycle controls leave the DOM after role reload.
      await expect(
        ownerPage.getByText('Ownership transferred. You are now an editor of this widget.'),
      ).toBeVisible({ timeout: 10_000 });
      await expect(ownerPage.getByRole('button', { name: 'Transfer ownership…' })).toHaveCount(0);
      await expect(ownerPage.getByRole('button', { name: 'Delete widget…' })).toHaveCount(0);

      const targetPage = await targetContext.newPage();
      await signIn(targetPage, targetEmail, password);
      await targetPage.goto(`/widgets/${widgetId}/settings`);
      await expect(targetPage.getByRole('button', { name: 'Transfer ownership…' })).toBeVisible({
        timeout: 10_000,
      });
      await expect(targetPage.getByRole('button', { name: 'Delete widget…' })).toBeVisible();

      // Browser feedback is backed by the exact persisted single-owner/member
      // invariant and one immutable transfer audit row.
      const persisted = await readOwnershipState(widgetId);
      expect(persisted.ownerId).toBe(targetId);
      expect(persisted.collaborators).toEqual([
        { user_id: ownerId, role: 'editor', accepted: true },
      ]);
      expect(persisted.transferAudits).toHaveLength(1);
    } finally {
      await ownerContext.close();
      await targetContext.close();
      if (widgetId) {
        const { url, headers } = e2eServiceContext();
        await fetch(`${url}/rest/v1/widgets?id=eq.${widgetId}`, {
          method: 'DELETE',
          headers,
        });
      }
      if (targetId) await deleteAuthUser(targetId);
      if (ownerId) await deleteAuthUser(ownerId);
    }
  });
});
