/**
 * Critical Path 3 — Announcement Publishing (WP-17).
 *
 * Uses a pre-authenticated owner context to create a new announcement through
 * the cross-widget Content hub — the primary creation surface since
 * `plan:overview-content-refresh` — and verifies it appears in the unified
 * list with canonical status language.
 */
import { test, expect, isConfigured, SEEDED_WIDGET_ID } from './fixtures/auth.fixture.js';

test.describe('Critical Path 3 — Announcement Publishing', () => {
  // These tests need both a Supabase URL and anon key; skip when either is absent.
  test.skip(!isConfigured, 'Supabase not configured');

  test('creates and publishes an announcement from the Content hub', async ({
    authedPage: page,
  }) => {
    const title = `E2E Announcement ${Date.now().toString(36)}`;
    const content = 'This announcement was created by an E2E test.';

    // The unified cross-widget list is the sweeping surface for content work.
    await page.goto('/content');

    // Header creation affordance opens the editor sheet.
    await page.getByRole('button', { name: /new (announcement|entry)/i }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await dialog.getByLabel('Widget', { exact: true }).selectOption(SEEDED_WIDGET_ID);

    // Fill the announcement form inside the editor.
    const titleInput = dialog
      .getByRole('textbox', { name: /title/i })
      .or(dialog.locator('input[placeholder*="title" i]'));
    await titleInput.fill(title);

    const contentInput = dialog
      .getByRole('textbox', { name: /message|content/i })
      .or(dialog.locator('textarea').first());
    await contentInput.fill(content);

    // Publish through the editor's submit action.
    await dialog.getByRole('button', { name: /publish announcement|save|create/i }).click();

    // Verify the announcement appears in the unified list with canonical
    // status language (never the retired "Unpublished" vocabulary).
    await expect(page.getByText(title).first()).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText(/unpublished/i)).toHaveCount(0);
  });

  test('deep-links straight into the create editor', async ({ authedPage: page }) => {
    await page.goto('/content?create=1');

    // The checklist and attention items hand users this exact URL; the editor
    // must open without any further clicks.
    await expect(page.getByRole('dialog')).toBeVisible({ timeout: 10_000 });
  });

  test('seeded widget content is manageable from its widget page too', async ({
    authedPage: page,
  }) => {
    // Widget-scoped management still exists; the hub is additive, not a move.
    await page.goto(`/widgets/${SEEDED_WIDGET_ID}`);
    await expect(
      page.getByRole('button', { name: /new announcement|create announcement|add announcement/i }),
    ).toBeVisible({ timeout: 10_000 });
  });
});
