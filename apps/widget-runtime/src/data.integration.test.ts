/**
 * Live widget runtime pipeline test (Supabase).
 *
 * Verifies, against the real hosted database:
 *   1. loadWidgetPayload returns the widget config + ONLY published announcements.
 *   2. recordBillableView inserts a usage_event (the row count increases).
 *
 * Skips automatically when Supabase env / TEST_WIDGET_ID are absent.
 */
import { describe, expect, it } from 'vitest';
import type { Env } from './env.js';
import { loadWidgetPayload, recordBillableView } from './data.js';

const env: Env = {
  DEFAULT_CACHE_TTL_SECONDS: '30',
  // Spread conditionally so we never assign explicit `undefined` (exactOptionalPropertyTypes).
  ...(process.env.SUPABASE_URL ? { SUPABASE_URL: process.env.SUPABASE_URL } : {}),
  ...(process.env.SUPABASE_SERVICE_ROLE_KEY
    ? { SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY }
    : {}),
};
const widgetId = process.env.TEST_WIDGET_ID;

const ready = Boolean(env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY && widgetId);
const run = describe.skipIf(!ready);

/** Counts usage_events for a widget via PostgREST exact count. */
async function countUsageEvents(id: string): Promise<number> {
  const res = await fetch(
    `${env.SUPABASE_URL}/rest/v1/usage_events?widget_id=eq.${id}&select=id`,
    {
      headers: {
        apikey: env.SUPABASE_SERVICE_ROLE_KEY as string,
        Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
        Prefer: 'count=exact',
        Range: '0-0',
      },
    },
  );
  const range = res.headers.get('content-range') ?? '*/0';
  return Number.parseInt(range.split('/')[1] ?? '0', 10);
}

run('widget runtime data pipeline (live Supabase)', () => {
  it('serves config + only published announcements', async () => {
    const payload = await loadWidgetPayload(env, widgetId as string, 30);
    expect(payload).not.toBeNull();
    expect(payload?.config.themeId).toBeTruthy();
    // Seed has 2 published + 1 draft; the draft must not be served.
    expect(payload?.announcements.length).toBe(2);
    expect(payload?.announcements.every((a) => typeof a.title === 'string')).toBe(true);
    // Ordered by sortOrder ascending.
    const orders = payload?.announcements.map((a) => a.sortOrder) ?? [];
    expect(orders).toEqual([...orders].sort((x, y) => x - y));
  });

  it('records a billable view (usage_events row count increases)', async () => {
    const before = await countUsageEvents(widgetId as string);
    await recordBillableView(env, widgetId as string);
    const after = await countUsageEvents(widgetId as string);
    expect(after).toBe(before + 1);
  });
});
