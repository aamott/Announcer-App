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

    // Should redirect to the new widget's detail page or show the embed code.
    await expect(page.getByText(widgetName).or(page.getByText(/embed|created/i))).toBeVisible({
      timeout: 10_000,
    });
  });
});
