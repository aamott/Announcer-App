/**
 * Critical Path 4 — Widget Rendering (WP-17).
 *
 * Verifies the widget runtime worker serves content for the seeded widget.
 * This tests the Cloudflare Worker, not the dashboard UI, so it uses a direct
 * HTTP fetch instead of Playwright page navigation.
 */
import { randomUUID } from 'node:crypto';
import { buildRenderedWidget } from '@announceit/widget-renderer';
import { embedScript } from '../apps/widget-runtime/src/embed.js';
import { test, expect } from '@playwright/test';
import { ensureE2eWidgetFixture, readE2eEnv } from '../scripts/ensure-e2e-users.mjs';
import { isConfigured } from './fixtures/auth.fixture.js';
import { createConfirmedTestUser, deleteAuthUser } from './helpers/auth-admin.js';
import { uniqueEmail } from './helpers/utils.js';

/** Widget runtime URL — defaults to localhost for local dev. */
const RUNTIME_URL = process.env['VITE_WIDGET_RUNTIME_URL'] ?? 'http://localhost:8788';

test.describe('Critical Path 4 — Widget Rendering', () => {
  // These tests need both a Supabase URL and anon key; skip when either is absent.
  test.skip(!isConfigured, 'Supabase not configured');

  test('widget runtime returns a valid rendered payload for a fresh fixture', async ({
    request,
  }) => {
    const env = readE2eEnv();
    if (!env) throw new Error('Missing dev E2E configuration.');
    const ownerId = await createConfirmedTestUser(uniqueEmail('e2e-embed'), randomUUID());
    try {
      const widgetId = randomUUID();
      await ensureE2eWidgetFixture({ ...env, E2E_WIDGET_ID: widgetId }, { id: ownerId });
      // The public payload route consumed by the embed loader is /widget/:id.
      // Playwright's API request context is not a browser cache, so the runtime
      // must produce the full documented payload rather than an empty/cached body.
      const res = await request.get(`${RUNTIME_URL}/widget/${widgetId}`);
      expect(res.status()).toBe(200);
      expect(res.headers()['content-type']).toContain('application/json');
      expect(res.headers()['cache-control']).toContain('private');

      const payload = (await res.json()) as {
        widgetId?: string;
        cacheTtlSeconds?: number;
        restricted?: boolean;
        unavailable?: boolean;
        announcements?: Array<{ title?: string; content?: string }>;
        rendered?: { css?: string; markup?: string; state?: string };
      };
      expect(payload.widgetId).toBe(widgetId);
      expect(payload.restricted).not.toBe(true);
      expect(payload.unavailable).not.toBe(true);
      expect(payload.cacheTtlSeconds).toEqual(expect.any(Number));

      // The fresh fixture places the published, scheduled, and expired entries
      // relative to this run. Its clock is independent of the shared fixtures.
      expect(payload.announcements).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            title: 'Winter Sale',
            content: 'Warm up with 15% off all week.',
          }),
        ]),
      );
      expect(payload.rendered?.state).toBe('content');
      expect(payload.rendered?.css).toContain(`data-announceit-instance="${widgetId}"`);
      expect(payload.rendered?.markup).toContain('Winter Sale');
      expect(payload.rendered?.markup).toContain('Warm up with 15% off all week.');
      expect(payload.rendered?.markup).not.toContain('Product Launch');
      expect(payload.rendered?.markup).not.toContain('Expired Promo');
      expect(payload.rendered?.markup).not.toContain('Quiet Draft');

      const compact = await request.get(`${RUNTIME_URL}/widget/${widgetId}?v=2`);
      expect(compact.ok()).toBe(true);
      expect(compact.headers()['cache-control']).toBe(res.headers()['cache-control']);
      await expect(compact.json()).resolves.toEqual({
        widgetId,
        rendered: payload.rendered,
        cacheTtlSeconds: payload.cacheTtlSeconds,
      });
    } finally {
      await deleteAuthUser(ownerId);
    }
  });

  test('widget runtime returns 404 for a valid-but-unknown widget id', async ({ request }) => {
    const res = await request.get(`${RUNTIME_URL}/widget/00000000-0000-0000-0000-000000000000`);
    expect(res.status()).toBe(404);
    await expect(res.json()).resolves.toEqual({ error: 'not_found' });
  });
});

test('isolates built-in styles across embeds and inherits styles from the host', async ({
  page,
}) => {
  const origin = 'https://embed.example.test';
  const contents = [{ title: 'Update', content: 'New this week.' }];
  const base = { tokens: {}, maxItems: 15, customCss: null, restrictedMessage: null };
  const shared = buildRenderedWidget(
    'announcement',
    { ...base, themeId: 'match-site' },
    contents,
    'match',
  );
  const sidebar = buildRenderedWidget(
    'announcement',
    {
      ...base,
      themeId: 'sidebar-card',
      customCss: '#announceit-sidebar .announceit-widget article { border-width: 3px; }',
    },
    contents,
    'sidebar',
  );
  let views = 0;
  await page.route(`${origin}/**`, async (route) => {
    const { pathname, search } = new URL(route.request().url());
    if (pathname === '/') {
      await route.fulfill({
        contentType: 'text/html',
        body: `<main style="color: #16253a; font-family: Georgia, serif">
          <div data-announceit="match"></div><div id="announceit-sidebar"></div>
        </main>`,
      });
      return;
    }
    expect(search).toBe('?v=2');
    views++;
    await route.fulfill({ json: { rendered: pathname.endsWith('/match') ? shared : sidebar } });
  });
  await page.goto(origin);
  await page.addScriptTag({ content: embedScript('match', origin) });
  const widget = page.locator('[data-announceit="match"] .announceit-widget');
  await expect(widget).toHaveCSS('font-family', 'Georgia, serif');
  await page.addScriptTag({ content: embedScript('sidebar', origin) });
  const other = page.locator('#announceit-sidebar .announceit-widget');
  await expect(other.locator('article')).toHaveCSS('border-top-width', '3px');
  await expect(widget).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await expect(widget).toHaveCSS('font-family', 'Georgia, serif');
  await expect(widget.locator('h3')).toHaveCSS('color', 'rgb(22, 37, 58)');
  await page.locator('main').evaluate((element) => {
    element.style.color = '#eee';
    element.style.setProperty('--announceit-accent', '#cae8ff');
  });
  await expect(widget).toHaveCSS('color', 'rgb(238, 238, 238)');
  await expect(widget.locator('h3')).toHaveCSS('color', 'rgb(202, 232, 255)');
  await expect(other).toHaveCSS('color', 'rgb(27, 31, 36)');
  expect(views).toBe(2);
});
