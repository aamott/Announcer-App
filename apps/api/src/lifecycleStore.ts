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
import { createPostgrestClient, type InsertAuditLogInput } from './postgrest.js';

/** The lifecycle-relevant shape of a widget row. */
interface LifecycleWidgetRecord {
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
  /** Returns false if the observed live row changed before the write. */
  setWidgetLifecycle(
    observed: LifecycleWidgetRecord,
    update: SetWidgetLifecycleInput,
  ): Promise<boolean>;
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
  const postgrest = createPostgrestClient(env);

  return {
    async getWidgetLifecycle(widgetId) {
      const rows = await postgrest.getRows<WidgetLifecycleRow>(
        `widgets?id=eq.${encodeURIComponent(widgetId)}` +
          `&select=id,owner_id,status,deleted_at&limit=1`,
        'getWidgetLifecycle',
      );
      const row = rows[0];
      return row
        ? { id: row.id, ownerId: row.owner_id, status: row.status, deletedAt: row.deleted_at }
        : null;
    },

    async setWidgetLifecycle(observed, update) {
      const response = await postgrest.request(
        `widgets?id=eq.${encodeURIComponent(observed.id)}` +
          `&owner_id=eq.${encodeURIComponent(observed.ownerId)}&status=eq.${observed.status}` +
          '&deleted_at=is.null&select=id',
        'setWidgetLifecycle',
        {
          method: 'PATCH',
          body: JSON.stringify({
            status: update.status,
            deleted_at: update.deletedAt,
            updated_at: new Date().toISOString(),
          }),
        },
        { Prefer: 'return=representation' },
      );
      const rows = (await response.json()) as Array<{ id: string }>;
      return rows.length > 0;
    },

    insertAuditLog: (input) => postgrest.insertAuditLog(input),
  };
}
