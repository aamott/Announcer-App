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
import { buildWidgetRuntimePayload, loadWidgetServingState, recordBillableView } from './data.js';

/** Loads the ready payload for the live fixture widget (fails loudly otherwise). */
async function loadReadyPayload(env: Parameters<typeof loadWidgetServingState>[0], id: string) {
  const result = await loadWidgetServingState(env, id);
  if (result.kind !== 'active') {
    throw new Error(`expected active widget for ${id}, got ${result.kind}`);
  }
  return buildWidgetRuntimePayload(env, result.widget, 30);
}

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

interface AnnouncementRow {
  readonly id: string;
  readonly title: string;
  readonly published: boolean;
  readonly sort_order: number;
}

async function fetchAnnouncementRows(id: string): Promise<AnnouncementRow[]> {
  const res = await fetch(
    `${env.SUPABASE_URL}/rest/v1/announcements?widget_id=eq.${id}&select=id,title,published,sort_order&order=sort_order.asc`,
    {
      headers: {
        apikey: env.SUPABASE_SERVICE_ROLE_KEY as string,
        Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
      },
    },
  );
  expect(res.ok).toBe(true);
  return (await res.json()) as AnnouncementRow[];
}

/** Counts usage_events for a widget via PostgREST exact count. */
async function countUsageEvents(id: string): Promise<number> {
  const res = await fetch(`${env.SUPABASE_URL}/rest/v1/usage_events?widget_id=eq.${id}&select=id`, {
    headers: {
      apikey: env.SUPABASE_SERVICE_ROLE_KEY as string,
      Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
      Prefer: 'count=exact',
      Range: '0-0',
    },
  });
  const range = res.headers.get('content-range') ?? '*/0';
  return Number.parseInt(range.split('/')[1] ?? '0', 10);
}

run('widget runtime data pipeline (live Supabase)', () => {
  it('serves config + only published announcements', async () => {
    const rows = await fetchAnnouncementRows(widgetId as string);
    const publishedRows = rows.filter((row) => row.published);
    const draftIds = new Set(rows.filter((row) => !row.published).map((row) => row.id));
    const payload = await loadReadyPayload(env, widgetId as string);
    expect(payload).not.toBeNull();
    expect(payload?.config.themeId).toBeTruthy();
    // The live database can accumulate content; drafts must not be served.
    expect(payload?.announcements.length).toBe(publishedRows.length);
    expect(payload?.announcements.every((a) => typeof a.title === 'string')).toBe(true);
    expect(payload?.announcements.every((a) => !draftIds.has(a.id))).toBe(true);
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

  // OPI-005 (configurable maxItems): integration coverage for loadWidgetPayload
  // capping is deferred. The TEST_WIDGET_ID's live config may not carry a
  // maxItems, and mutating it here would risk breaking the assertions above
  // (which expect payload.announcements.length === publishedRows.length) and
  // leave the shared fixture in a polluted state. The pure unit test for
  // capAnnouncements in data.test.ts covers the capping logic end-to-end.
});
