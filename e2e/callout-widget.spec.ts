import { test, expect, isConfigured } from './fixtures/auth.fixture.js';
import { retireCreatedWidget } from './helpers/cleanup.js';
import { uniqueWidgetName } from './helpers/utils.js';

test.describe('Callout widget', () => {
  // This browser test needs a disposable Supabase instance and the local Workers.
  test.skip(!isConfigured, 'Supabase not configured');

  test('creates, previews, publishes, and embeds a callout', async ({ authedPage: page }) => {
    const widgetName = uniqueWidgetName();
    const heading = 'A helpful update';
    const message = 'Read the latest details here.';
    const linkLabel = 'Learn more';
    const linkUrl = 'https://example.com/details';
    let widgetId: string | null = null;

    try {
      await page.goto('/widgets');
      await page.getByRole('button', { name: /create widget|new widget/i }).click();
      await page.getByRole('radio', { name: /callout/i }).check();
      await page.getByRole('button', { name: 'Next' }).click();
      await page.getByLabel('Widget name').fill(widgetName);
      await page.getByRole('button', { name: 'Next' }).click();
      await page.getByRole('button', { name: 'Create widget' }).click();

      const editLink = page.getByRole('link', { name: 'Add Callout content' });
      await expect(editLink).toBeVisible();
      widgetId =
        /\/widgets\/([^/]+)$/.exec((await editLink.getAttribute('href')) ?? '')?.[1] ?? null;
      expect(widgetId).not.toBeNull();
      await editLink.click();

      await page.getByLabel('Heading', { exact: true }).fill(heading);
      await page.getByLabel('Message', { exact: true }).fill(message);
      await page.getByLabel('Link label (optional)').fill(linkLabel);
      await page.getByLabel('Link URL (optional)').fill(linkUrl);
      const preview = page.frameLocator('iframe[title="Callout preview"]');
      await expect(preview.getByText(heading)).toBeVisible();
      await expect(preview.getByText(message)).toBeVisible();
      await expect(preview.getByRole('link', { name: linkLabel })).toHaveAttribute('href', linkUrl);

      await page.getByRole('button', { name: 'Publish changes' }).click();
      await expect(page.getByText('Callout saved.')).toBeVisible();
      await page.reload();
      await expect(page.getByLabel('Heading', { exact: true })).toHaveValue(heading);
      await expect(page.getByLabel('Message', { exact: true })).toHaveValue(message);
      await expect(page.getByLabel('Link label (optional)')).toHaveValue(linkLabel);
      await expect(page.getByLabel('Link URL (optional)')).toHaveValue(linkUrl);

      await page.goto(`/dev/embed-test/${widgetId}`);
      const embed = page.locator(`[data-announceit="${widgetId}"]`);
      await expect(embed.getByText(heading)).toBeVisible();
      await expect(embed.getByText(message)).toBeVisible();
      await expect(embed.getByRole('link', { name: linkLabel })).toHaveAttribute('href', linkUrl);
    } finally {
      if (widgetId) await retireCreatedWidget(widgetId, widgetName);
    }
  });
});
