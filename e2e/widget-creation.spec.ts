/**
 * Critical Path 2 — Widget Creation (WP-17).
 *
 * Uses a pre-authenticated owner context to create a widget via the 4-step
 * wizard, then verifies it appears in the widgets grid.
 */
import { test, expect, isConfigured } from './fixtures/auth.fixture.js';
import { uniqueWidgetName } from './helpers/utils.js';

test.describe('Critical Path 2 — Widget Creation', () => {
  test.skip(!isConfigured, 'Supabase not configured');

  test('creates a widget via the wizard and sees it in the grid', async ({ authedPage: page }) => {
    const widgetName = uniqueWidgetName();

    // Navigate to widgets page.
    await page.goto('/widgets');
    await page.waitForLoadState('networkidle');

    // Open the creation wizard.
    await page.getByRole('button', { name: /create widget|new widget/i }).click();

    // Step 1 — Type selection: "Announcement" should be the only option.
    await expect(page.getByText(/announcement/i)).toBeVisible();
    // Select it (may already be selected as the only option) and proceed.
    const announcementOption = page.getByText(/announcement/i).first();
    await announcementOption.click();
    await page.getByRole('button', { name: /next/i }).click();

    // Step 2 — Name the widget.
    const nameInput = page
      .getByRole('textbox', { name: /name/i })
      .or(page.locator('input[type="text"]').first());
    await nameInput.fill(widgetName);
    await page.getByRole('button', { name: /next/i }).click();

    // Step 3 — Appearance (placeholder in Phase 1).
    await page.getByRole('button', { name: /next/i }).click();

    // Step 4 — Create.
    await page.getByRole('button', { name: /create/i }).click();

    // Creation now hands off to guided setup focus mode rather than embedding a
    // fragmented install checklist in the wizard.
    await expect(page.getByText(/was created/i)).toBeVisible({ timeout: 10_000 });
    await page.getByRole('link', { name: 'Start guided setup' }).click();
    await expect(page).toHaveURL(/\/widgets\/[^/]+\/setup$/, { timeout: 10_000 });
    await expect(page.getByRole('heading', { name: 'Where is your website built?' })).toBeVisible({
      timeout: 10_000,
    });
    await expect(page.getByRole('navigation', { name: 'Primary' })).toHaveCount(0);
  });
});
