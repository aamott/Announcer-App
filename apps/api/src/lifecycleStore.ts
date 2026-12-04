/**
 * Persistence boundary for widget lifecycle transitions, plus the production
 * Supabase PostgREST implementation (service-role + `fetch`-only, so it runs
 * in Cloudflare Workers). Server-only — never ships to the browser.
 *
 * The service role bypasses RLS by design; the handler in `lifecycle.ts`
 * re-enforces owner-only authorization before any mutation. Lifecycle columns
 * (`status`, `deleted_at`, `first_served_at`) are never browser-writable
 * (migration 0009), so this store is the ONLY write path for them.
 */
import type { WidgetStatus } from '@announceit/types';
import type { Env } from './env.js';
import type { InsertAuditLogInput } from './collaboratorsStore.js';

/** The lifecycle-relevant shape of a widget row. */
export interface LifecycleWidgetRecord {
  readonly id: string;
  readonly ownerId: string;
  readonly status: WidgetStatus;
  readonly deletedAt: string | null;
}

/** A lifecycle mutation: the new status plus tombstone state. */
export interface SetWidgetLifecycleInput {
  readonly status: WidgetStatus;
  readonly deletedAt: string | null;
}

/**
 * Persistence boundary for lifecycle transitions. Implemented by
 * {@link createSupabaseLifecycleStore} in production and by an in-memory fake
 * in tests, so the handler runs without a database or network.
 */
export interface LifecycleStore {
  getWidgetLifecycle(widgetId: string): Promise<LifecycleWidgetRecord | null>;
  setWidgetLifecycle(widgetId: string, update: SetWidgetLifecycleInput): Promise<void>;
  insertAuditLog(input: InsertAuditLogInput): Promise<void>;
}

interface WidgetLifecycleRow {
  id: string;
  owner_id: string;
  status: WidgetStatus;
  deleted_at: string | null;
}

/**
 * Builds the production {@link LifecycleStore} backed by Supabase PostgREST
 * with the service-role key.
 *
 * @param env - Worker env exposing the Supabase URL + service-role key.
 */
export function createSupabaseLifecycleStore(env: Env): LifecycleStore {
  const base = env.SUPABASE_URL.replace(/\/$/, '');

  function headers(extra: Record<string, string> = {}): Record<string, string> {
    return {
      apikey: env.SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
      'Content-Type': 'application/json',
      ...extra,
    };
  }

  return {
    async getWidgetLifecycle(widgetId) {
      const res = await fetch(
        `${base}/rest/v1/widgets?id=eq.${encodeURIComponent(widgetId)}` +
          `&select=id,owner_id,status,deleted_at&limit=1`,
        { headers: headers() },
      );
      if (!res.ok) throw new Error(`getWidgetLifecycle failed: ${res.status}`);
      const rows = (await res.json()) as WidgetLifecycleRow[];
      const row = rows[0];
      return row
        ? { id: row.id, ownerId: row.owner_id, status: row.status, deletedAt: row.deleted_at }
        : null;
    },

    async setWidgetLifecycle(widgetId, update) {
      const res = await fetch(`${base}/rest/v1/widgets?id=eq.${encodeURIComponent(widgetId)}`, {
        method: 'PATCH',
        headers: headers({ Prefer: 'return=minimal' }),
        body: JSON.stringify({
          status: update.status,
          deleted_at: update.deletedAt,
          updated_at: new Date().toISOString(),
        }),
      });
      if (!res.ok) throw new Error(`setWidgetLifecycle failed: ${res.status}`);
    },

    async insertAuditLog(input) {
      const res = await fetch(`${base}/rest/v1/audit_logs`, {
        method: 'POST',
        headers: headers({ Prefer: 'return=minimal' }),
        body: JSON.stringify({
          widget_id: input.widgetId,
          actor_user_id: input.actorUserId,
          action: input.action,
          metadata: input.metadata,
        }),
      });
      if (!res.ok) throw new Error(`insertAuditLog failed: ${res.status}`);
    },
  };
}
