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

/** Loads published announcements for a widget, ordered by sort order. */
export async function fetchPublishedAnnouncements(
  env: Env,
  widgetId: string,
  maxItems: number | null = null,
): Promise<PublicAnnouncement[]> {
  const c = creds(env);
  let url =
    `${c.url}/rest/v1/announcements?widget_id=eq.${encodeURIComponent(widgetId)}` +
    `&published=eq.true&select=id,title,content,sort_order&order=sort_order.asc,created_at.desc`;
  if (maxItems !== null && Number.isFinite(maxItems)) {
    const n = Math.floor(Math.min(maxItems, Number.MAX_SAFE_INTEGER));
    if (n > 0) {
      url += `&limit=${n}`;
    }
  }
  const res = await fetch(url, { headers: headers(c) });
  if (!res.ok) throw new Error(`fetchPublishedAnnouncements failed: ${res.status}`);
  const rows = (await res.json()) as Array<{
    id: string;
    title: string;
    content: string;
    sort_order: number;
  }>;
  return rows.map((r) => ({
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
