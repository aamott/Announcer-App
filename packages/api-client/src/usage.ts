import type { SupabaseClient } from '@supabase/supabase-js';

/** Informational daily usage for a widget, scoped by the caller's RLS policies. */
export interface UsageView {
  readonly widgetId: string;
  /** ISO-8601 timestamp at the beginning of the UTC day. */
  readonly occurredAt: string;
  readonly views: number;
}

interface UsageDayRow {
  readonly widget_id: string;
  readonly usage_date: string;
  readonly view_count: number;
}

export interface UsageQuery {
  readonly widgetId?: string;
  /** Inclusive lower bound as a YYYY-MM-DD UTC date. */
  readonly sinceDay?: string;
}

// Keep in sync with list_widget_usage_days. The scalar response bypasses the
// PostgREST row cap, so a short page always means the query is exhausted.
const USAGE_PAGE_SIZE = 500;

export async function listUsageViews(
  client: SupabaseClient,
  query: UsageQuery = {},
): Promise<UsageView[]> {
  const views: UsageView[] = [];
  let cursor: UsageDayRow | undefined;

  for (;;) {
    const { data, error } = await client.rpc('list_widget_usage_days', {
      p_widget_id: query.widgetId,
      p_since: query.sinceDay,
      p_after_widget: cursor?.widget_id,
      p_after_day: cursor?.usage_date,
    });
    if (error) throw new Error(`Failed to load daily usage: ${error.message}`);
    if (!Array.isArray(data)) throw new Error('Expected a page of daily usage totals');

    const page = data as UsageDayRow[];
    for (const row of page) {
      views.push({
        widgetId: row.widget_id,
        occurredAt: `${row.usage_date}T00:00:00Z`,
        views: row.view_count,
      });
    }
    if (page.length < USAGE_PAGE_SIZE) return views;
    cursor = page.at(-1);
  }
}
