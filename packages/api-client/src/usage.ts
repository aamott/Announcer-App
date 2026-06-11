/**
 * Read-only access to `usage_events` for INFORMATIONAL analytics (WP-10).
 *
 * IMPORTANT: this data is informational only. It is **NOT** the billing source
 * of truth — Stripe is (see `plan docs/11_DATABASE_SCHEMA.md` and
 * `plan docs/04_BILLING_AND_PAYG.MD`). Never compute billable usage from these
 * rows; billing is reconciled from Stripe-verified billing events (WP-11).
 *
 * Reads run with the caller's anon session; Row Level Security (migration 0002,
 * `usage_events_select_member`) limits visibility to widgets the user is a
 * member of. These helpers never bypass RLS — a denied read surfaces as an
 * error rather than leaking another tenant's data.
 *
 * The functions are pure data-access (they take an explicit `SupabaseClient`),
 * which keeps them framework-agnostic and unit-testable with a fake client.
 */
import type { SupabaseClient } from '@supabase/supabase-js';

/** Table + the minimal column set needed to aggregate view counts. */
const USAGE_EVENTS_TABLE = 'usage_events';
const USAGE_VIEW_COLUMNS = 'widget_id, occurred_at, view_count';

/**
 * A single recorded usage event, slimmed to just what view aggregation needs.
 *
 * We intentionally omit `id` and `billing_reported`: analytics must not surface
 * or depend on billing-reporting state (Stripe owns billing).
 */
export interface UsageView {
  readonly widgetId: string;
  /** ISO-8601 timestamp (UTC) the views occurred at. */
  readonly occurredAt: string;
  /** Number of views recorded by this event (>= 1). */
  readonly views: number;
}

/** Shape of a `usage_events` row (selected columns) as returned by Supabase. */
interface UsageViewRow {
  widget_id: string;
  occurred_at: string;
  view_count: number;
}

/** Optional filters for {@link listUsageViews}. */
export interface UsageQuery {
  /** Restrict to a single widget (the widget-detail Analytics tab). */
  readonly widgetId?: string;
  /** Only include events at/after this ISO-8601 timestamp. */
  readonly since?: string;
}

/**
 * Lists usage events visible to the current user, oldest first.
 *
 * Visibility is enforced by RLS, not by this query. The result is intended to
 * be aggregated client-side into the Phase 1 metrics (total / monthly /
 * per-widget views). For larger datasets this should move to a DB-side
 * aggregate (RPC or materialized view); Phase 1's internal MVP volume does not
 * require it yet.
 *
 * @param client - Supabase client (anon session).
 * @param query - Optional widget + time-window filters.
 * @returns Slim, camelCased usage views ready for aggregation.
 */
export async function listUsageViews(
  client: SupabaseClient,
  query: UsageQuery = {},
): Promise<UsageView[]> {
  let request = client
    .from(USAGE_EVENTS_TABLE)
    .select(USAGE_VIEW_COLUMNS)
    .order('occurred_at', { ascending: true });

  if (query.widgetId) {
    request = request.eq('widget_id', query.widgetId);
  }
  if (query.since) {
    request = request.gte('occurred_at', query.since);
  }

  const { data, error } = await request;
  if (error) {
    throw new Error(`Failed to load usage events: ${error.message}`);
  }

  return ((data ?? []) as UsageViewRow[]).map((row) => ({
    widgetId: row.widget_id,
    occurredAt: row.occurred_at,
    views: row.view_count,
  }));
}
