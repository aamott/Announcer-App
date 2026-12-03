/**
 * Minimal Supabase REST (PostgREST) client for the widget runtime.
 *
 * Uses `fetch` only (no SDK) so it runs unchanged in Cloudflare Workers. All
 * calls use the SERVICE ROLE key and therefore bypass RLS — this code is trusted
 * server-side only and must never run in the browser. Reads are scoped explicitly
 * by widget id; writes are limited to usage events.
 */
import type { PublicAnnouncement, WidgetConfig } from '@announceit/types';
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

interface WidgetRow {
  readonly id: string;
  readonly config: WidgetConfig;
}

/** Loads a widget's config, or `null` if it does not exist. */
export async function fetchWidget(env: Env, widgetId: string): Promise<WidgetRow | null> {
  const c = creds(env);
  const url = `${c.url}/rest/v1/widgets?id=eq.${encodeURIComponent(widgetId)}&select=id,config&limit=1`;
  const res = await fetch(url, { headers: headers(c) });
  if (!res.ok) throw new Error(`fetchWidget failed: ${res.status}`);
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
export async function insertUsageEvent(
  env: Env,
  widgetId: string,
  viewCount = 1,
): Promise<void> {
  const c = creds(env);
  const res = await fetch(`${c.url}/rest/v1/usage_events`, {
    method: 'POST',
    headers: headers(c, { Prefer: 'return=minimal' }),
    body: JSON.stringify({ widget_id: widgetId, view_count: viewCount }),
  });
  if (!res.ok) throw new Error(`insertUsageEvent failed: ${res.status}`);
}
