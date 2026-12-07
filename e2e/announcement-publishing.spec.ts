/**
 * Critical Path 3 — Announcement Publishing (WP-17).
 *
 * Uses a pre-authenticated owner context to create a new announcement on the
 * seeded widget and verifies it appears in the content list.
 */
import { test, expect, isConfigured, SEEDED_WIDGET_ID } from './fixtures/auth.fixture.js';
import { navigateToWidgetTab } from './helpers/utils.js';

test.describe('Critical Path 3 — Announcement Publishing', () => {
  test.skip(!isConfigured, 'Supabase not configured');

  test('creates and publishes an announcement on the seeded widget', async ({
    authedPage: page,
  }) => {
    const title = `E2E Announcement ${Date.now().toString(36)}`;
    const content = 'This announcement was created by an E2E test.';

    // Navigate to the seeded widget's page (announcements live on the page body now).
    await navigateToWidgetTab(page, SEEDED_WIDGET_ID, 'content');

    // Click the "New Announcement" or "Create Announcement" button.
    await page
      .getByRole('button', { name: /new announcement|create announcement|add announcement/i })
      .click();

    // Fill the announcement form.
    // Title input — look for a labeled input or the first visible text input.
    const titleInput = page
      .getByRole('textbox', { name: /title/i })
      .or(page.locator('input[placeholder*="title" i]'));
    await titleInput.fill(title);

    // Content — could be a textarea or rich text editor.
    const contentInput = page
      .getByRole('textbox', { name: /message|content/i })
      .or(page.locator('textarea').first());
    await contentInput.fill(content);

    // Save / publish.
    await page
      .getByRole('button', { name: /save|publish|create/i })
      .first()
      .click();

    // Verify the announcement appears in the list.
    await expect(page.getByText(title)).toBeVisible({ timeout: 10_000 });
  });
});
