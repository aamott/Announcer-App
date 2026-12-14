/**
 * Minimal Supabase REST (PostgREST) client for the widget runtime.
 *
 * Uses `fetch` only (no SDK) so it runs unchanged in Cloudflare Workers. All
 * calls use the SERVICE ROLE key and therefore bypass RLS — this code is trusted
 * server-side only and must never run in the browser. Reads are scoped explicitly
 * by widget or owner id; writes are limited to usage events and the idempotent
 * first-served instrumentation update.
 */
import {
  DEFAULT_MAX_ITEMS,
  isWithinScheduleWindow,
  normalizeMaxItems,
  type PublicAnnouncement,
  type SubscriptionStatus,
  type Tier,
  type WidgetConfig,
  type WidgetStatus,
  type WidgetType,
} from '@announceit/types';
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

const OWNER_SUBSCRIPTION_COLUMNS =
  'tier,status,payg_enabled,spending_cap_cents,current_period_start';
const OWNER_PAYG_COLUMNS = ',payg_consented_at,stripe_subscription_id';

function ownerSubscriptionColumns(env: Env): string {
  return OWNER_SUBSCRIPTION_COLUMNS + (env.PAYG_ACTIVATED === 'true' ? OWNER_PAYG_COLUMNS : '');
}

export interface OwnerSubscription {
  readonly tier: Tier;
  readonly status: SubscriptionStatus;
  readonly payg_enabled: boolean;
  readonly payg_consented_at?: string | null;
  readonly stripe_subscription_id?: string | null;
  readonly spending_cap_cents: number | null;
  readonly current_period_start: string;
}

/** Reads the subscription details needed for the serving decision. */
export async function fetchOwnerSubscription(
  env: Env,
  ownerId: string,
): Promise<OwnerSubscription | null> {
  const c = creds(env);
  const response = await fetch(
    `${c.url}/rest/v1/subscriptions?user_id=eq.${encodeURIComponent(ownerId)}` +
      `&select=${ownerSubscriptionColumns(env)}&limit=1`,
    { headers: headers(c) },
  );
  if (!response.ok) throw new Error(`Subscription lookup failed: ${response.status}`);
  const rows = (await response.json()) as OwnerSubscription[];
  if (!Array.isArray(rows)) throw new Error('Subscription lookup returned an invalid result');
  return rows[0] ?? null;
}

export interface WidgetRow {
  readonly id: string;
  /** Account whose subscription, allowance, and spending controls govern serving. */
  readonly owner_id: string;
  readonly owner?: { readonly subscription: OwnerSubscription | null } | null;
  readonly config: WidgetConfig;
  readonly type?: WidgetType;
  /** Lifecycle columns. Optional so pre-lifecycle rows/fixtures remain valid. */
  readonly status?: WidgetStatus;
  readonly deleted_at?: string | null;
  readonly first_served_at?: string | null;
  readonly content_revision?: string;
}

/**
 * Returns true when PostgREST rejected a query because a recently added column
 * does not exist yet (deploy-order skew before a migration runs). Postgres
 * reports unknown columns as SQLSTATE 42703 through a 400 response; message
 * matching is a fallback for PostgREST versions/proxies whose body shape differs.
 */
async function isUnknownColumnError(res: Response, columnPattern: RegExp): Promise<boolean> {
  if (res.status !== 400) return false;
  try {
    const body = (await res.json()) as { code?: unknown; message?: unknown };
    const message = typeof body.message === 'string' ? body.message.toLowerCase() : '';
    return (
      body.code === '42703' ||
      (/column/.test(message) && /does not exist/.test(message) && columnPattern.test(message))
    );
  } catch {
    return false;
  }
}

async function retryWithoutSubscription(response: Response): Promise<boolean> {
  if (response.status !== 400) return true;
  const error = await response
    .clone()
    .json()
    .catch(() => null);
  if (typeof error !== 'object' || error === null || !('code' in error)) return false;
  return error.code === 'PGRST200' || error.code === 'PGRST201';
}

/**
 * Loads metadata and the owner's subscription in one read. If the subscription
 * join fails, fall back to metadata so billing can fail open separately.
 *
 * Deploy-order fallback: additive migration 0009 should be applied before this
 * runtime, but a brief skew must not become a public widget outage. If the
 * lifecycle projection is rejected because those columns do not exist yet, the
 * worker retries the pre-migration `id,owner_id,config` projection. Omitting lifecycle
 * fields is already the backwards-compatible "active and live" representation
 * consumed by `loadWidgetRuntimeState`.
 */
export async function fetchWidget(env: Env, widgetId: string): Promise<WidgetRow | null> {
  // PostgreSQL accepts optional hyphens between groups of four hex digits.
  if (!/^[a-f0-9]{4}(?:-?[a-f0-9]{4}){7}$/i.test(widgetId)) return null;
  const c = creds(env);
  const baseQuery = `${c.url}/rest/v1/widgets?id=eq.${encodeURIComponent(widgetId)}`;
  const lifecycleUrl = `${baseQuery}&select=id,owner_id,type,config,status,deleted_at,first_served_at`;
  const subscription = `owner:users!widgets_owner_id_fkey(subscription:subscriptions!subscriptions_user_id_fkey(${ownerSubscriptionColumns(env)}))`;
  const options = { headers: headers(c) };
  const withRevision = env.CF_VERSION_METADATA?.id ? ',content_revision' : '';
  let res = await fetch(`${lifecycleUrl}${withRevision},${subscription}&limit=1`, options);
  if (withRevision && !res.ok && (await isUnknownColumnError(res.clone(), /content_revision/))) {
    res = await fetch(`${lifecycleUrl},${subscription}&limit=1`, options);
  }
  if (!res.ok && (await retryWithoutSubscription(res))) {
    res = await fetch(`${lifecycleUrl}&limit=1`, options);
  }

  if (!res.ok) {
    if (!(await isUnknownColumnError(res, /status|deleted_at|first_served_at/))) {
      throw new Error(`fetchWidget failed: ${res.status}`);
    }
    const legacyUrl = `${baseQuery}&select=id,owner_id,type,config&limit=1`;
    const legacyRes = await fetch(legacyUrl, options);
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
  const limit = normalizeMaxItems(maxItems);
  url += `&limit=${limit}`;
  return url;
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
  maxItems: number | null = DEFAULT_MAX_ITEMS,
): Promise<PublicAnnouncement[]> {
  const c = creds(env);
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  let res = await fetch(`${c.url}/rest/v1/rpc/list_widget_public_announcements`, {
    method: 'POST',
    headers: headers(c),
    body: JSON.stringify({
      p_widget_id: widgetId,
      p_limit: normalizeMaxItems(maxItems),
      p_at: nowIso,
    }),
  });
  if (res.status === 404) {
    const url = buildAnnouncementsQuery(c.url, widgetId, maxItems, nowIso, true);
    res = await fetch(url, { headers: headers(c) });
  }

  if (!res.ok && (await isUnknownColumnError(res, /starts_at|ends_at/))) {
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

/** Earliest time a scheduled announcement can change the currently rendered feed. */
export async function nextWidgetContentTransition(
  env: Env,
  widgetId: string,
  after: string,
): Promise<string | null> {
  const c = creds(env);
  const res = await fetch(`${c.url}/rest/v1/rpc/next_widget_content_transition`, {
    method: 'POST',
    headers: headers(c),
    body: JSON.stringify({ p_widget_id: widgetId, p_after: after }),
  });
  if (!res.ok) throw new Error(`Schedule lookup failed: ${res.status}`);
  const value: unknown = await res.json();
  if (value === null || (typeof value === 'string' && Number.isFinite(Date.parse(value))))
    return value;
  throw new Error('Schedule lookup returned an invalid timestamp');
}

/** Inserts a usage event (billable view) for analytics + billing reporting. */
export async function insertUsageEvent(
  env: Env,
  widgetId: string,
  viewCount = 1,
  ownerId?: string,
  paygCycleId?: string,
): Promise<void> {
  const c = creds(env);
  const url = `${c.url}/rest/v1/usage_events`;
  const legacyBody = { widget_id: widgetId, view_count: viewCount };
  const options: RequestInit = {
    method: 'POST',
    headers: headers(c, { Prefer: 'return=minimal' }),
    body: JSON.stringify({ ...legacyBody, billing_owner_id: ownerId, payg_cycle_id: paygCycleId }),
  };
  let res = await fetch(url, options);
  if (ownerId && !paygCycleId && res.status === 400) {
    const body = (await res.json().catch(() => null)) as { code?: string } | null;
    if (body?.code === 'PGRST204') {
      res = await fetch(url, { ...options, body: JSON.stringify(legacyBody) });
    }
  }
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
