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
const RUNTIME_URL =
  process.env['VITE_WIDGET_RUNTIME_URL'] ?? 'http://localhost:8788';

test.describe('Critical Path 4 — Widget Rendering', () => {
  test.skip(!isConfigured, 'Supabase not configured');

  test('widget runtime returns content for the seeded widget', async ({ request }) => {
    // The widget runtime serves content at /widgets/:id or /v1/widgets/:id.
    const res = await request.get(`${RUNTIME_URL}/widgets/${SEEDED_WIDGET_ID}`);

    // The worker should respond (it may return JSON or the widget payload).
    // Accept 200 (success) or 304 (cache hit).
    expect([200, 304]).toContain(res.status());

    if (res.status() === 200) {
      const body = await res.text();
      // The response should contain widget data — either JSON with announcements
      // or an HTML/JS payload referencing the widget.
      expect(body.length).toBeGreaterThan(0);
    }
  });

  test('widget runtime returns 404 for nonexistent widget', async ({ request }) => {
    const res = await request.get(
      `${RUNTIME_URL}/widgets/00000000-0000-0000-0000-000000000000`,
    );
    expect([404, 400]).toContain(res.status());
  });
});
