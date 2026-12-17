import { test, expect, isConfigured } from './fixtures/auth.fixture.js';
import { retireCreatedWidget } from './helpers/cleanup.js';
import { uniqueWidgetName } from './helpers/utils.js';

const cases = [
  {
    type: 'Blog',
    newItem: 'New post',
    titleLabel: 'Title',
    bodyLabel: 'Post',
    title: 'A longer update',
    body: 'This is the complete post, including the final sentence.',
  },
  {
    type: 'FAQ',
    newItem: 'New question',
    titleLabel: 'Question',
    bodyLabel: 'Answer',
    title: 'How does this work?',
    body: 'This is the complete answer, including the final sentence.',
  },
] as const;

// The shared owner has only one disposable widget slot beyond the fixture.
test.describe.serial('Expandable feed widgets', () => {
  // This browser test needs a disposable Supabase instance and the local Workers.
  test.skip(!isConfigured, 'Supabase not configured');

  for (const example of cases) {
    test(`${example.type} drafts stay private and published content expands`, async ({
      authedPage: page,
      browser,
    }) => {
      const widgetName = uniqueWidgetName();
      let widgetId: string | null = null;

      try {
        await page.goto('/widgets');
        await page.getByRole('button', { name: /create widget|new widget/i }).click();
        await page.getByRole('radio', { name: new RegExp(example.type, 'i') }).check();
        await page.getByRole('button', { name: 'Next' }).click();
        await page.getByLabel('Widget name').fill(widgetName);
        await page.getByRole('button', { name: 'Next' }).click();
        await page.getByRole('button', { name: 'Create widget' }).click();

        const contentLink = page.getByRole('link', { name: `Add ${example.type} content` });
        await expect(contentLink).toBeVisible();
        widgetId =
          /\/widgets\/([^/]+)$/.exec((await contentLink.getAttribute('href')) ?? '')?.[1] ?? null;
        expect(widgetId).not.toBeNull();
        await contentLink.click();

        await page.getByRole('button', { name: example.newItem }).click();
        await page.getByLabel(example.titleLabel, { exact: true }).fill(example.title);
        await page.getByLabel(example.bodyLabel, { exact: true }).fill(example.body);
        await page.getByRole('button', { name: /^preview /i }).click();
        await expect(
          page
            .getByRole('dialog')
            .frameLocator('iframe[title^="Preview "]')
            .getByText(example.body),
        ).toBeVisible();
        await page.getByRole('button', { name: 'Hide preview' }).click();
        await page.getByText('Draft', { exact: true }).click();
        await expect(page.getByRole('radio', { name: 'Draft', exact: true })).toBeChecked();
        await page.getByRole('button', { name: /save/i }).click();
        await expect(page.getByText(example.title, { exact: true })).toBeVisible();

        const embedUrl = new URL(`/dev/embed-test/${widgetId}`, page.url()).href;
        const storageState = await page.context().storageState();
        const draftContext = await browser.newContext({ storageState });
        try {
          const draftPage = await draftContext.newPage();
          await draftPage.goto(embedUrl);
          const draftEmbed = draftPage.locator(`[data-announceit="${widgetId}"]`);
          await expect(draftEmbed).toHaveAttribute('data-announceit-state', 'empty');
          await expect(draftEmbed.getByText(example.title)).toHaveCount(0);
        } finally {
          await draftContext.close();
        }

        await page.getByRole('button', { name: 'Publish', exact: true }).click();
        await expect(page.getByRole('button', { name: 'End now' })).toBeVisible();

        // A fresh context avoids reusing the draft response's short public cache.
        const readerContext = await browser.newContext({
          storageState,
          viewport: { width: 375, height: 812 },
        });
        try {
          const reader = await readerContext.newPage();
          await reader.goto(embedUrl);
          const embed = reader.locator(`[data-announceit="${widgetId}"]`);
          const summary = embed.locator('summary').filter({ hasText: example.title });
          await expect(summary).toBeVisible();
          const details = summary.locator('..');
          await expect(details).not.toHaveAttribute('open', '');
          await expect(embed.getByText(example.body)).toBeHidden();
          await summary.focus();
          await reader.keyboard.press('Enter');
          await expect(details).toHaveAttribute('open', '');
          await expect(embed.getByText(example.body)).toBeVisible();
        } finally {
          await readerContext.close();
        }
      } finally {
        if (widgetId) await retireCreatedWidget(widgetId, widgetName);
      }
    });
  }
});
