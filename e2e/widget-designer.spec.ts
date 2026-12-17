/**
 * Browser smoke coverage for the routed Widget Designer (plan:designer-route).
 * Unit tests own detailed editing/persistence behavior; these specs prove the
 * production route composition, native radio groups, preview stage, and navigation
 * guard in a browser. Edits are discarded so the seeded widget is unchanged.
 */
import { expect, isConfigured, SEEDED_WIDGET_ID, test } from './fixtures/auth.fixture.js';
import { clickRadioLabel } from './helpers/utils.js';
import { pathToFileURL } from 'node:url';

// These tests need both a Supabase URL and anon key; skip when either is absent.
test.skip(!isConfigured, 'Supabase env vars are not configured');

test.describe('widget designer route', () => {
  test('renders the routed designer with preview controls and guards dirty navigation', async ({
    authedPage,
  }) => {
    await authedPage.goto(`/widgets/${SEEDED_WIDGET_ID}/design`);

    await expect(authedPage.getByRole('heading', { name: /customize/i })).toBeVisible();
    await expect(authedPage.getByRole('group', { name: 'Editor mode' })).toBeVisible();
    await expect(authedPage.getByRole('region', { name: 'Theme' })).toBeVisible();
    await expect(authedPage.getByRole('button', { name: 'More designer actions' })).toBeVisible();
    await expect(authedPage.getByTitle('Widget preview')).toBeVisible();

    await clickRadioLabel(authedPage, 'Layout');
    await expect(authedPage.getByLabel('Include up to')).toBeVisible();
    await clickRadioLabel(authedPage, 'Text');
    await expect(authedPage.getByLabel('Font family')).toBeVisible();
    await clickRadioLabel(authedPage, 'Spacing');
    await expect(authedPage.getByLabel('Corner radius value')).toBeVisible();
    await clickRadioLabel(authedPage, 'Colors');
    await authedPage.getByRole('button', { name: 'Edit CSS', exact: true }).click();
    await expect(authedPage.getByRole('radio', { name: 'Overrides' })).toBeChecked();
    await clickRadioLabel(authedPage, 'Design');
    await expect(authedPage.getByRole('radio', { name: 'Colors' })).toBeChecked();

    await clickRadioLabel(authedPage, 'Theme');
    await clickRadioLabel(authedPage, 'Minimal');
    await expect(authedPage.getByText('Unsaved changes')).toBeVisible();

    await authedPage.getByRole('link', { name: /back to/i }).click();
    await expect(authedPage.getByText('Leave without saving?')).toBeVisible();
    await authedPage.getByRole('button', { name: 'Keep editing' }).click();
    await expect(authedPage.getByText('Leave without saving?')).toBeHidden();

    await authedPage.getByRole('button', { name: 'Discard' }).click();
    await authedPage.getByRole('button', { name: 'Yes, discard' }).click();
    await expect(authedPage.getByText('Unsaved changes')).toBeHidden();
  });

  test('shares preview width and background between Design and Code', async ({ authedPage }) => {
    await authedPage.goto(`/widgets/${SEEDED_WIDGET_ID}/design`);
    const frame = authedPage.getByTitle('Widget preview');
    const originalFrame = await frame.elementHandle();
    const menu = authedPage.getByRole('button', { name: 'More designer actions' });
    const device = authedPage.getByLabel('Device width');
    const background = authedPage.getByRole('combobox', { name: 'Page background', exact: true });
    const page = authedPage.getByLabel('Simulated customer page');
    await expect(device).toBeHidden();
    await menu.focus();
    await authedPage.keyboard.press('Enter');
    await authedPage.keyboard.press('Tab');
    await expect(device).toBeFocused();
    await device.selectOption('mobile');
    await background.selectOption('dark');
    await authedPage.keyboard.press('Escape');
    await expect(menu).toBeFocused();
    await expect(device).toBeHidden();
    await expect(authedPage.locator('[data-device-frame]')).toHaveCSS('width', '375px');
    await expect(page).toHaveCSS('background-color', 'rgb(20, 23, 28)');
    const widgetWidth = (await frame.boundingBox())?.width;
    await clickRadioLabel(authedPage, '</> Code');
    expect(await originalFrame?.evaluate((element) => element.isConnected)).toBe(true);
    expect((await frame.boundingBox())?.width).toBe(widgetWidth);
    await expect(page).toHaveCSS('background-color', 'rgb(20, 23, 28)');

    await menu.click();
    await expect(device).toHaveValue('mobile');
    await expect(background).toHaveValue('dark');
    await device.selectOption('tablet');
    await background.selectOption('custom');
    await authedPage.getByLabel('Custom page background color').fill('#123456');
    await menu.click();
    await clickRadioLabel(authedPage, 'Design');
    await expect(authedPage.locator('[data-device-frame]')).toHaveCSS('width', '640px');
    await expect(page).toHaveCSS('background-color', 'rgb(18, 52, 86)');
    await expect(authedPage.getByRole('button', { name: 'Save' })).toBeDisabled();
  });

  test('previews site adaptation and inspects a rendered heading', async ({ authedPage }) => {
    await authedPage.goto(`/widgets/${SEEDED_WIDGET_ID}/design`);
    await clickRadioLabel(authedPage, 'Match site');
    const frame = authedPage.frameLocator('iframe[title="Widget preview"]');
    const widget = frame.locator('.announceit-widget');
    await expect(widget).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    await expect(widget).toHaveCSS('font-family', 'Georgia, serif');
    await expect(widget).toHaveCSS('color', 'rgb(20, 23, 28)');
    const menu = authedPage.getByRole('button', { name: 'More designer actions' });
    await menu.click();
    await authedPage.getByRole('combobox', { name: 'Page background' }).selectOption('dark');
    await menu.click();
    await expect(widget).toHaveCSS('color', 'rgb(240, 242, 245)');

    await clickRadioLabel(authedPage, '</> Code');
    await authedPage.getByLabel('CSS help', { exact: true }).click();
    await authedPage.getByRole('button', { name: 'Inspect preview' }).click();
    const heading = frame.locator('body[data-announceit-inspection] .announceit-widget h3').first();
    await heading.click();
    await expect(heading).toHaveAttribute('data-announceit-inspected', '');
    await expect(authedPage.getByRole('combobox', { name: 'Widget part' })).toHaveValue('heading');
    await expect(authedPage.getByText('Tokens: --aw-title-size, --aw-accent')).toBeVisible();
    await authedPage.getByRole('button', { name: 'Edit heading CSS' }).click();
    await expect(authedPage.getByRole('radio', { name: 'Overrides' })).toBeChecked();
    await expect(authedPage.getByTitle('Widget preview')).toHaveAttribute(
      'srcdoc',
      expect.stringContaining('/* Add styles here */'),
    );
    await expect(frame.locator('body')).not.toHaveAttribute('data-announceit-inspection');
  });

  test('downloads a working offline preview and imports CSS for review', async ({
    authedPage,
    browser,
  }, testInfo) => {
    await authedPage.goto(`/widgets/${SEEDED_WIDGET_ID}/design`);
    const menu = authedPage.getByRole('button', { name: /more designer actions/i });
    await menu.click();
    const [preview] = await Promise.all([
      authedPage.waitForEvent('download'),
      authedPage.getByRole('button', { name: 'Download local preview' }).click(),
    ]);
    const html = testInfo.outputPath('announceit-preview.html');
    await preview.saveAs(html);

    const offline = await browser.newContext({ offline: true });
    try {
      const page = await offline.newPage();
      await page.goto(pathToFileURL(html).href);
      const widget = page.frameLocator('iframe').locator('.announceit-widget');
      await expect(widget).toContainText('New this week');
      await page.getByLabel('Custom CSS').fill('.announceit-widget { border: 4px solid red; }');
      await expect(widget).toHaveCSS('border-top-width', '4px');
      await expect(widget).toHaveCSS('border-top-color', 'rgb(255, 0, 0)');
      const [patch] = await Promise.all([
        page.waitForEvent('download'),
        page.getByRole('button', { name: 'Download CSS changes for review' }).click(),
      ]);
      const json = testInfo.outputPath('announceit-design.json');
      await patch.saveAs(json);
      await authedPage.locator('input[type=file]').setInputFiles(json);
      await expect(authedPage.getByText('Review the imported CSS', { exact: false })).toBeVisible();
      await expect(authedPage.getByText('Unsaved changes')).toBeVisible();
      await expect(
        authedPage
          .frameLocator('iframe[title="Widget preview"]')
          .locator('.announceit-widget')
          .first(),
      ).toHaveCSS('border-top-width', '4px');
    } finally {
      await offline.close();
    }
  });

  test('inserts the selected design token at the desktop editor cursor', async ({ authedPage }) => {
    await authedPage.goto(`/widgets/${SEEDED_WIDGET_ID}/design`);
    await clickRadioLabel(authedPage, '</> Code');
    await clickRadioLabel(authedPage, 'Overrides');
    await authedPage.locator('.monaco-editor').click({ position: { x: 95, y: 24 } });
    await authedPage.keyboard.press('ControlOrMeta+End');
    await authedPage.keyboard.insertText('\n.announceit-widget { color: }');
    await authedPage.keyboard.press('ArrowLeft');
    await authedPage
      .getByRole('combobox', { name: 'Design token variables' })
      .selectOption('--aw-accent');
    await authedPage.getByRole('button', { name: 'Insert', exact: true }).click();
    await expect(authedPage.getByTitle('Widget preview')).toHaveAttribute(
      'srcdoc',
      expect.stringContaining('.announceit-widget { color: var(--aw-accent)}'),
    );
  });

  test('gives the editor the space below the preview when the phone keyboard is open', async ({
    authedPage,
  }) => {
    await authedPage.setViewportSize({ width: 390, height: 844 });
    await authedPage.goto(`/widgets/${SEEDED_WIDGET_ID}/design`);
    await clickRadioLabel(authedPage, 'Spacing');
    const radius = authedPage.getByLabel('Corner radius value');
    await radius.focus();
    await resizeVisualViewport(440);
    const customize = authedPage.getByRole('group', { name: 'Customize widget' });
    await expect(customize).toBeHidden();
    await expect(radius).toBeFocused();
    await resizeVisualViewport(844);
    await expect(customize).toBeVisible();
    await authedPage.getByRole('button', { name: /switch to Code mode/i }).click();
    await clickRadioLabel(authedPage, 'Overrides');

    const editor = authedPage.locator('.monaco-editor');
    const preview = authedPage.getByRole('main', { name: 'Preview' });
    const header = authedPage.getByRole('banner');
    const cssView = authedPage.getByRole('group', { name: 'CSS view' });
    const tokens = authedPage.getByRole('combobox', { name: 'Design token variables' });
    const help = authedPage.getByLabel('CSS help', { exact: true });
    await expect(editor).toBeVisible();
    await expect(cssView).toBeVisible();
    await expect(help).toBeVisible();
    await help.click();
    await expect(authedPage.getByRole('heading', { name: 'CSS help' })).toBeVisible();
    await help.click();
    await tokens.selectOption('--aw-accent');
    await expect(authedPage.getByText('Headings, links, and navigation accents.')).toBeVisible();
    await expect(authedPage.getByLabel('Resolved theme value')).toBeVisible();
    expect(await authedPage.getByText(/line \d+, column \d+/i).count()).toBe(0);
    await editor.click({ position: { x: 95, y: 24 } });
    await authedPage.keyboard.press('ControlOrMeta+End');
    await authedPage.keyboard.insertText('\n.announceit-widget { color red; }');
    const diagnostic = authedPage.getByRole('button', { name: /^line \d+, column \d+\./i });
    await expect(diagnostic).toContainText(/colon/i);

    async function resizeVisualViewport(height: number) {
      await authedPage.evaluate((nextHeight) => {
        const viewport = window.visualViewport;
        if (!viewport) throw new Error('VisualViewport is required for the phone layout.');
        Object.defineProperty(viewport, 'height', { configurable: true, value: nextHeight });
        viewport.dispatchEvent(new Event('resize'));
      }, height);
    }
    await resizeVisualViewport(440);
    await expect(cssView).toBeHidden();
    await expect(diagnostic).toBeHidden();
    await expect(tokens).toBeHidden();
    await expect(help).toBeHidden();
    expect(await editor.evaluate((element) => element.contains(document.activeElement))).toBe(true);
    const menu = authedPage.getByRole('button', { name: 'More designer actions' });
    await menu.click();
    const options = authedPage.getByRole('group', { name: 'Designer options' });
    await expect(options).toBeVisible();
    await resizeVisualViewport(280);
    await expect
      .poll(async () => {
        const box = await options.boundingBox();
        return box ? box.y + box.height : Infinity;
      })
      .toBeLessThanOrEqual(280);
    expect(await options.evaluate((element) => element.scrollHeight > element.clientHeight)).toBe(
      true,
    );
    await authedPage.getByLabel('Device width').selectOption('tablet');
    await expect(authedPage.locator('[data-device-frame]')).toHaveCSS('width', '640px');
    await menu.click();
    await resizeVisualViewport(440);
    await expect
      .poll(async () => {
        const [top, stage, code] = await Promise.all([
          header.boundingBox(),
          preview.boundingBox(),
          editor.boundingBox(),
        ]);
        return Boolean(
          top &&
          stage &&
          code &&
          Math.abs(stage.y - top.y - top.height) <= 1 &&
          Math.abs(code.y - stage.y - stage.height) <= 1 &&
          code.height > 250,
        );
      })
      .toBe(true);

    await resizeVisualViewport(844);
    await expect(cssView).toBeVisible();
    await expect(tokens).toBeVisible();
    await expect(editor).toBeVisible();
    await expect(diagnostic).toBeVisible();
    await menu.click();
    await authedPage.getByRole('button', { name: 'Discard changes' }).click();
    await expect(options).toBeHidden();
    await expect(authedPage.getByRole('alertdialog')).toBeVisible();
    await authedPage.getByRole('button', { name: 'Keep editing' }).click();
    await expect(diagnostic).toBeVisible();
  });
});
