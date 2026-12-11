/**
 * Shared Supabase PostgREST plumbing for API-worker stores.
 *
 * Centralizes service-role headers, base-URL normalization, common response
 * handling, and immutable audit-log insertion so each store only contains its
 * table-specific queries and row mapping. Server-only — never ships to the
 * browser. This module intentionally stays inside the API worker deploy unit;
 * the widget runtime keeps its own minimal client.
 */
import type { AuditAction } from '@announceit/types';
import type { Env } from './env.js';

/** Fields for an immutable audit-log insert. */
export interface InsertAuditLogInput {
  readonly widgetId: string;
  readonly actorUserId: string;
  readonly action: AuditAction;
  readonly metadata: Record<string, unknown>;
}

/**
 * Error thrown for a non-OK PostgREST response. Carries the response body so
 * callers can map typed database failures (e.g. the `tier_limit_exceeded`
 * quota triggers) — and so server-side logs keep the diagnosis. The body never
 * reaches clients: the worker boundary sanitizes untyped errors to a generic
 * 500 (see `index.ts`).
 */
export class PostgrestError extends Error {
  constructor(
    action: string,
    readonly status: number,
    readonly body: string,
  ) {
    super(`${action} failed: ${status}`);
    this.name = 'PostgrestError';
  }
}

/** Common fetch primitives shared by service-role PostgREST stores. */
export interface PostgrestClient {
  /** GETs rows from a PostgREST query path, throwing on a non-OK response. */
  getRows<T>(query: string, action: string): Promise<T[]>;
  /** Performs a PostgREST request, throwing `${action} failed: status` on non-OK. */
  request(
    path: string,
    action: string,
    init?: RequestInit,
    extraHeaders?: Record<string, string>,
  ): Promise<Response>;
  /** Inserts an immutable audit-log row. */
  insertAuditLog(input: InsertAuditLogInput): Promise<void>;
}

/**
 * Builds the shared service-role PostgREST client used by API-worker stores.
 * The service role bypasses RLS; authorization must be enforced by handlers
 * before any store mutation.
 *
 * @param env - Worker env exposing the Supabase URL + service-role key.
 */
export function createPostgrestClient(env: Env): PostgrestClient {
  const base = env.SUPABASE_URL.replace(/\/$/, '');

  /** Builds the service-role auth headers (optionally with extras). */
  function headers(extra: Record<string, string> = {}): Record<string, string> {
    return {
      apikey: env.SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
      'Content-Type': 'application/json',
      ...extra,
    };
  }

  async function request(
    path: string,
    action: string,
    init: RequestInit = {},
    extraHeaders: Record<string, string> = {},
  ): Promise<Response> {
    const res = await fetch(`${base}/rest/v1/${path}`, {
      ...init,
      headers: headers(extraHeaders),
    });
    if (!res.ok) {
      // Best-effort body capture: failure to read it must never mask the real
      // HTTP failure being reported.
      let body = '';
      try {
        body = await res.text();
      } catch {
        body = '';
      }
      throw new PostgrestError(action, res.status, body);
    }
    return res;
  }

  return {
    async getRows<T>(query: string, action: string): Promise<T[]> {
      const res = await request(query, action);
      return (await res.json()) as T[];
    },

    request,

    async insertAuditLog(input) {
      await request(
        'audit_logs',
        'insertAuditLog',
        {
          method: 'POST',
          body: JSON.stringify({
            widget_id: input.widgetId,
            actor_user_id: input.actorUserId,
            action: input.action,
            metadata: input.metadata,
          }),
        },
        { Prefer: 'return=minimal' },
      );
    },
  };
}
