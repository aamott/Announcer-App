/**
 * Critical Path 4 — Widget Rendering (WP-17).
 *
 * Verifies the widget runtime worker serves content for the seeded widget.
 * This tests the Cloudflare Worker, not the dashboard UI, so it uses a direct
 * HTTP fetch instead of Playwright page navigation.
 */
import { test, expect } from '@playwright/test';
import { isConfigured, SEEDED_WIDGET_ID } from './fixtures/auth.fixture.js';

/** Widget runtime URL — defaults to localhost for local dev. */
const RUNTIME_URL = process.env['VITE_WIDGET_RUNTIME_URL'] ?? 'http://localhost:8788';

test.describe('Critical Path 4 — Widget Rendering', () => {
  // These tests need both a Supabase URL and anon key; skip when either is absent.
  test.skip(!isConfigured, 'Supabase not configured');

  test('widget runtime returns a valid rendered payload for the seeded widget', async ({
    request,
  }) => {
    // The public payload route consumed by the embed loader is /widget/:id.
    // Playwright's API request context is not a browser cache, so the runtime
    // must produce the full documented payload rather than an empty/cached body.
    const res = await request.get(`${RUNTIME_URL}/widget/${SEEDED_WIDGET_ID}`);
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
    expect(payload.widgetId).toBe(SEEDED_WIDGET_ID);
    expect(payload.restricted).not.toBe(true);
    expect(payload.unavailable).not.toBe(true);
    expect(payload.cacheTtlSeconds).toEqual(expect.any(Number));

    // The provisioning fixture guarantees the live "Winter Sale" announcement;
    // publishing specs may add their own live rows to the same dev fixture.
    expect(payload.announcements).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          title: 'Winter Sale',
          content: 'Warm up with 15% off all week.',
        }),
      ]),
    );
    expect(payload.rendered?.state).toBe('content');
    expect(payload.rendered?.css).toEqual(expect.any(String));
    expect(payload.rendered?.markup).toContain('Winter Sale');
    expect(payload.rendered?.markup).toContain('Warm up with 15% off all week.');
    expect(payload.rendered?.markup).not.toContain('Product Launch');
    expect(payload.rendered?.markup).not.toContain('Expired Promo');
    expect(payload.rendered?.markup).not.toContain('Quiet Draft');
  });

  test('widget runtime returns 404 for a valid-but-unknown widget id', async ({ request }) => {
    const res = await request.get(`${RUNTIME_URL}/widget/00000000-0000-0000-0000-000000000000`);
    expect(res.status()).toBe(404);
    await expect(res.json()).resolves.toEqual({ error: 'not_found' });
  });
});
