/**
 * Critical Path 2 — Widget Creation (WP-17).
 *
 * Uses a pre-authenticated owner context to create a widget via the 4-step
 * wizard, then verifies the post-create guided-setup handoff.
 */
import { test, expect, isConfigured } from './fixtures/auth.fixture.js';
import { retireCreatedWidget } from './helpers/cleanup.js';
import { uniqueWidgetName } from './helpers/utils.js';

test.describe('Critical Path 2 — Widget Creation', () => {
  // These tests need both a Supabase URL and anon key; skip when either is absent.
  test.skip(!isConfigured, 'Supabase not configured');

  test('creates a widget via the wizard and enters guided setup', async ({ authedPage: page }) => {
    const widgetName = uniqueWidgetName();
    let createdWidgetId: string | null = null;

    try {
      // Navigate to widgets page.
      await page.goto('/widgets');
      await page.waitForLoadState('networkidle');

      // Open the creation wizard.
      await page.getByRole('button', { name: /create widget|new widget/i }).click();

      // Step 1 — Type selection: "Announcement" should be the only option and is
      // preselected in the redesigned native-radio card.
      const announcementOption = page.getByRole('radio', { name: /announcement/i });
      await expect(announcementOption).toBeChecked();
      await announcementOption.click();
      await page.getByRole('button', { name: /next/i }).click();

      // Step 2 — Name the widget.
      const nameInput = page
        .getByRole('textbox', { name: /name/i })
        .or(page.locator('input[type="text"]').first());
      await nameInput.fill(widgetName);
      await page.getByRole('button', { name: /next/i }).click();

      // Step 3 — Appearance explains the default theme and submits creation.
      // Step 4 is the post-create setup handoff, not another pre-create Next step.
      await page.getByRole('button', { name: /create widget/i }).click();

      // Creation now hands off to guided setup focus mode rather than embedding a
      // fragmented install checklist in the wizard.
      await expect(page.getByText(/was created/i)).toBeVisible({ timeout: 10_000 });
      const setupLink = page.getByRole('link', { name: 'Start guided setup' });
      const href = await setupLink.getAttribute('href');
      createdWidgetId = /\/widgets\/([^/]+)\/setup$/.exec(href ?? '')?.[1] ?? null;
      await setupLink.click();
      await expect(page).toHaveURL(/\/widgets\/[^/]+\/setup$/, { timeout: 10_000 });
      createdWidgetId ??= /\/widgets\/([^/]+)\/setup$/.exec(page.url())?.[1] ?? null;
      await expect(page.getByRole('heading', { name: 'Where is your website built?' })).toBeVisible(
        {
          timeout: 10_000,
        },
      );
      await expect(page.getByRole('navigation', { name: 'Primary' })).toHaveCount(0);
    } finally {
      // The free tier has room for exactly one widget beyond the persistent
      // fixture. Retire only the uniquely named row created above so repeated
      // local runs do not consume the owner's widget quota.
      if (createdWidgetId) await retireCreatedWidget(createdWidgetId, widgetName);
    }
  });
});
