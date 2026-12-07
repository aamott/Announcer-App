/**
 * Browser smoke coverage for the routed Widget Designer (plan:designer-route).
 * Unit tests own detailed editing/persistence behavior; these specs prove the
 * production route composition, real radiogroups, preview stage, and navigation
 * guard in a browser. Edits are discarded so the seeded widget is unchanged.
 */
import { expect, isConfigured, SEEDED_WIDGET_ID, test } from './fixtures/auth.fixture.js';

test.skip(!isConfigured, 'Supabase env vars are not configured');

test.describe('widget designer route', () => {
  test('renders the routed designer with preview controls and guards dirty navigation', async ({
    authedPage,
  }) => {
    await authedPage.goto(`/widgets/${SEEDED_WIDGET_ID}/design`);

    await expect(authedPage.getByRole('heading', { name: /customize/i })).toBeVisible();
    await expect(authedPage.getByRole('radiogroup', { name: 'Editor mode' })).toBeVisible();
    await expect(authedPage.getByRole('radiogroup', { name: 'Theme' })).toBeVisible();
    await expect(
      authedPage.getByRole('radiogroup', { name: 'Preview device width' }),
    ).toBeVisible();
    await expect(
      authedPage.getByRole('radiogroup', { name: 'Preview page context' }),
    ).toBeVisible();
    await expect(authedPage.getByTitle('Widget preview')).toBeVisible();
    await expect(authedPage.getByText(/frame/)).toBeVisible();

    await authedPage.getByRole('radio', { name: 'Minimal' }).click();
    await expect(authedPage.getByText('Unsaved changes')).toBeVisible();

    await authedPage.getByRole('link', { name: /back to/i }).click();
    await expect(authedPage.getByText('Leave without saving?')).toBeVisible();
    await authedPage.getByRole('button', { name: 'Keep editing' }).click();
    await expect(authedPage.getByText('Leave without saving?')).toBeHidden();

    await authedPage.getByRole('button', { name: 'Discard' }).click();
    await authedPage.getByRole('button', { name: 'Yes, discard' }).click();
    await expect(authedPage.getByText('Unsaved changes')).toBeHidden();
  });

  test('switches device width and page context without squishing or saving widget config', async ({
    authedPage,
  }) => {
    await authedPage.goto(`/widgets/${SEEDED_WIDGET_ID}/design`);
    await expect(authedPage.getByTitle('Widget preview')).toBeVisible();

    await authedPage.getByRole('radio', { name: 'Mobile preview' }).click();
    await expect(authedPage.locator('[data-device-frame]')).toHaveCSS('width', '375px');

    await authedPage.getByRole('radio', { name: 'Dark page preview context' }).click();
    await expect(authedPage.getByText(/context: dark page/i)).toBeVisible();
    await expect(authedPage.getByText('Unsaved changes')).toBeHidden();

    await authedPage.getByRole('radio', { name: 'Custom page background' }).click();
    await expect(authedPage.getByLabel('Custom page background color')).toBeVisible();
  });
});
