/**
 * Minimal Supabase REST (PostgREST) client for the widget runtime.
 *
 * Uses `fetch` only (no SDK) so it runs unchanged in Cloudflare Workers. All
 * calls use the SERVICE ROLE key and therefore bypass RLS — this code is trusted
 * server-side only and must never run in the browser. Reads are scoped explicitly
 * by widget id; writes are limited to usage events and the idempotent
 * first-served instrumentation update.
 */
import type { PublicAnnouncement, WidgetConfig, WidgetStatus } from '@announceit/types';
import type { Env } from './env.js';
import { normalizeMaxItemsLimit } from './maxItems.js';
import { isWithinScheduleWindow } from './scheduling.js';

interface SupabaseCreds {
  readonly url: string;
  readonly serviceKey: string;
}

function creds(env: Env): SupabaseCreds {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error('Supabase env not configured (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY)');
  }
  return { url: env.SUPABASE_URL, serviceKey: env.SUPABASE_SERVICE_ROLE_KEY };
}

function headers(c: SupabaseCreds, extra: Record<string, string> = {}): Record<string, string> {
  return {
    apikey: c.serviceKey,
    Authorization: `Bearer ${c.serviceKey}`,
    'Content-Type': 'application/json',
    ...extra,
  };
}

export interface WidgetRow {
  readonly id: string;
  readonly config: WidgetConfig;
  /** Lifecycle columns. Optional so pre-lifecycle rows/fixtures remain valid. */
  readonly status?: WidgetStatus;
  readonly deleted_at?: string | null;
  readonly first_served_at?: string | null;
}

/**
 * Returns true when PostgREST rejected the lifecycle-column projection because
 * migration 0009 has not been applied yet. Postgres reports unknown columns as
 * SQLSTATE 42703 through a 400 response; message matching is a fallback for
 * PostgREST versions/proxies whose body shape differs slightly.
 */
async function isUnknownLifecycleColumnError(res: Response): Promise<boolean> {
  if (res.status !== 400) return false;
  try {
    const body = (await res.json()) as { code?: unknown; message?: unknown };
    const message = typeof body.message === 'string' ? body.message.toLowerCase() : '';
    return (
      body.code === '42703' ||
      /column\s+\w*\.?(status|deleted_at|first_served_at)\s+does not exist/.test(message) ||
      (/column/.test(message) &&
        /does not exist/.test(message) &&
        /(status|deleted_at|first_served_at)/.test(message))
    );
  } catch {
    return false;
  }
}

/**
 * Loads a widget's config + lifecycle state, or `null` if it does not exist.
 *
 * Deploy-order fallback: additive migration 0009 should be applied before this
 * runtime, but a brief skew must not become a public widget outage. If the
 * lifecycle projection is rejected because those columns do not exist yet, the
 * worker retries the pre-migration `id,config` projection. Omitting lifecycle
 * fields is already the backwards-compatible "active and live" representation
 * consumed by `loadWidgetRuntimeState`.
 */
export async function fetchWidget(env: Env, widgetId: string): Promise<WidgetRow | null> {
  const c = creds(env);
  const baseQuery = `${c.url}/rest/v1/widgets?id=eq.${encodeURIComponent(widgetId)}`;
  const lifecycleUrl = `${baseQuery}&select=id,config,status,deleted_at,first_served_at&limit=1`;
  const res = await fetch(lifecycleUrl, { headers: headers(c) });

  if (!res.ok) {
    if (!(await isUnknownLifecycleColumnError(res))) {
      throw new Error(`fetchWidget failed: ${res.status}`);
    }
    const legacyUrl = `${baseQuery}&select=id,config&limit=1`;
    const legacyRes = await fetch(legacyUrl, { headers: headers(c) });
    if (!legacyRes.ok) throw new Error(`fetchWidget legacy fallback failed: ${legacyRes.status}`);
    const rows = (await legacyRes.json()) as WidgetRow[];
    return rows[0] ?? null;
  }

  const rows = (await res.json()) as WidgetRow[];
  return rows[0] ?? null;
}

interface AnnouncementServingRow {
  readonly id: string;
  readonly title: string;
  readonly content: string;
  readonly sort_order: number;
  /** Window columns; absent when serving through the pre-0010 fallback. */
  readonly starts_at?: string | null;
  readonly ends_at?: string | null;
}

/**
 * Builds the announcement feed query.
 *
 * Serving rule (plan:announcement-scheduling): published AND now within the
 * half-open window [starts_at, ends_at), with NULL start = started and NULL
 * end = no automatic end. The window filter is encoded in the query — a pure
 * time comparison against the worker's clock — so the `maxItems` limit applies
 * to eligible rows only (a scheduled/ended row can never crowd a live one out
 * of a capped feed). The nested and(or(),or()) expresses the two independent
 * null-or-compare clauses in one PostgREST logical-operator parameter.
 */
function buildAnnouncementsQuery(
  base: string,
  widgetId: string,
  maxItems: number | null,
  nowIso: string,
  withWindows: boolean,
): string {
  const select = withWindows
    ? 'id,title,content,sort_order,starts_at,ends_at'
    : 'id,title,content,sort_order';
  let url =
    `${base}/rest/v1/announcements?widget_id=eq.${encodeURIComponent(widgetId)}` +
    `&published=eq.true&select=${select}&order=sort_order.asc,created_at.desc`;
  if (withWindows) {
    const now = encodeURIComponent(nowIso);
    url +=
      `&and=(or(starts_at.is.null,starts_at.lte.${now}),` +
      `or(ends_at.is.null,ends_at.gt.${now}))`;
  }
  const limit = normalizeMaxItemsLimit(maxItems);
  if (limit !== null) {
    url += `&limit=${limit}`;
  }
  return url;
}

/**
 * True when PostgREST rejected the window projection/filter because migration
 * 0010 has not been applied yet (same 42703 contract as the lifecycle columns).
 */
async function isUnknownWindowColumnError(res: Response): Promise<boolean> {
  if (res.status !== 400) return false;
  try {
    const body = (await res.json()) as { code?: unknown; message?: unknown };
    const message = typeof body.message === 'string' ? body.message.toLowerCase() : '';
    return (
      body.code === '42703' ||
      (/column/.test(message) &&
        /does not exist/.test(message) &&
        /(starts_at|ends_at)/.test(message))
    );
  } catch {
    return false;
  }
}

/**
 * Loads published announcements for a widget, ordered by sort order.
 *
 * Rows outside their scheduling window are excluded twice on purpose, mirroring
 * the `capAnnouncements` belt-and-braces pattern: the query filter keeps the
 * limit correct, and the pure in-worker predicate (`isWithinScheduleWindow`)
 * re-checks every returned row so the serving contract holds even if the query
 * path changes. Deploy-order fallback: if migration 0010 has not been applied
 * when this runtime ships, the window projection is retried as the legacy
 * pre-scheduling query — semantically exact, because pre-migration rows all
 * have NULL windows and therefore serve on `published` alone.
 */
export async function fetchPublishedAnnouncements(
  env: Env,
  widgetId: string,
  maxItems: number | null = null,
): Promise<PublicAnnouncement[]> {
  const c = creds(env);
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const url = buildAnnouncementsQuery(c.url, widgetId, maxItems, nowIso, true);
  let res = await fetch(url, { headers: headers(c) });

  if (!res.ok && (await isUnknownWindowColumnError(res))) {
    const legacyUrl = buildAnnouncementsQuery(c.url, widgetId, maxItems, nowIso, false);
    res = await fetch(legacyUrl, { headers: headers(c) });
  }
  if (!res.ok) throw new Error(`fetchPublishedAnnouncements failed: ${res.status}`);

  const rows = (await res.json()) as AnnouncementServingRow[];
  // Defensive pure-time re-filter: legacy rows without window fields pass
  // through unchanged (undefined windows are unbounded by contract).
  return rows
    .filter((r) => isWithinScheduleWindow(r.starts_at, r.ends_at, nowMs))
    .map((r) => ({
      id: r.id,
      title: r.title,
      content: r.content,
      sortOrder: r.sort_order,
    }));
}

/** Inserts a usage event (billable view) for analytics + billing reporting. */
export async function insertUsageEvent(env: Env, widgetId: string, viewCount = 1): Promise<void> {
  const c = creds(env);
  const res = await fetch(`${c.url}/rest/v1/usage_events`, {
    method: 'POST',
    headers: headers(c, { Prefer: 'return=minimal' }),
    body: JSON.stringify({ widget_id: widgetId, view_count: viewCount }),
  });
  if (!res.ok) throw new Error(`insertUsageEvent failed: ${res.status}`);
}

/**
 * Sets `widgets.first_served_at` exactly once via an idempotent null-only
 * update: the `first_served_at=is.null` filter makes concurrent first-serve
 * writes harmless (losers match zero rows), and the write never touches any
 * other column.
 */
export async function markFirstServedAt(env: Env, widgetId: string): Promise<void> {
  const c = creds(env);
  const res = await fetch(
    `${c.url}/rest/v1/widgets?id=eq.${encodeURIComponent(widgetId)}&first_served_at=is.null`,
    {
      method: 'PATCH',
      headers: headers(c, { Prefer: 'return=minimal' }),
      body: JSON.stringify({ first_served_at: new Date().toISOString() }),
    },
  );
  if (!res.ok) throw new Error(`markFirstServedAt failed: ${res.status}`);
}
