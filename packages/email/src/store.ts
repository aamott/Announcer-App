/**
 * Notification persistence (SERVER-ONLY).
 *
 * Every email is recorded in the `notifications` table BEFORE sending and updated
 * afterwards, so delivery is logged, auditable, and retryable
 * (09_EMAIL_AND_NOTIFICATIONS.MD). The {@link NotificationStore} interface keeps
 * the DB layer injectable so the orchestration can be tested without a database.
 *
 * {@link SupabaseNotificationStore} mirrors the service-role REST pattern used by
 * `apps/api/src/supabase.ts` / `apps/widget-runtime/src/supabase.ts` so it works
 * from Cloudflare Workers without the Node `pg` driver.
 */
/** Window in which an idempotency key dedupes notification creation (1h).
 * Long enough to absorb concurrent duplicate invocations of one transition;
 * short enough that a genuine repeat of the same transition (re-role, remove
 * after re-invite) still notifies. Matches the intent of Resend's own 24h
 * send-level dedupe without permanently suppressing distinct lifecycle events. */
export const IDEMPOTENCY_WINDOW_MS = 60 * 60 * 1000;

import type { NotificationChannel, NotificationStatus } from '@announceit/types';
import type { FetchLike } from './transport.js';

/** A persisted notification row, mapped to camelCase. */
export interface NotificationRecord {
  readonly id: string;
  /** Null when the recipient has no account (invitation lifecycle emails). */
  readonly userId: string | null;
  /**
   * The delivery address, persisted whether or not the recipient has an
   * account. Null only for rows written before the column existed.
   */
  readonly recipientEmail: string | null;
  readonly channel: NotificationChannel;
  /** The {@link import('./types.js').EmailKind} value, stored as text. */
  readonly kind: string;
  readonly status: NotificationStatus;
  /** Arbitrary JSON; carries the rendered email, idempotency key, and errors. */
  readonly payload: Record<string, unknown>;
  readonly createdAt: string;
  readonly sentAt: string | null;
}

/** Fields required to insert a new pending notification. */
export interface CreateNotificationInput {
  /** Recipient account id, or `null` when the recipient has no account. */
  readonly userId: string | null;
  /** Delivery address — always persisted so accountless sends are auditable. */
  readonly recipientEmail: string;
  readonly channel: NotificationChannel;
  readonly kind: string;
  readonly payload: Record<string, unknown>;
}

/**
 * Persistence boundary for notifications. Implemented by
 * {@link SupabaseNotificationStore} in production and by an in-memory fake in
 * tests (see `./testing.ts`).
 */
export interface NotificationStore {
  /** Inserts a new notification with status `pending` and returns it. */
  create(input: CreateNotificationInput): Promise<NotificationRecord>;
  /** Marks a notification `sent`, recording `sentAt` and the provider message id. */
  markSent(
    record: NotificationRecord,
    providerMessageId: string | null,
  ): Promise<NotificationRecord>;
  /** Marks a notification `failed`, recording the error for later retry. */
  markFailed(record: NotificationRecord, error: string): Promise<NotificationRecord>;
  /** Finds an existing notification by its idempotency key, or `null`. */
  findByIdempotencyKey(idempotencyKey: string): Promise<NotificationRecord | null>;
  /** Loads a notification by id, or `null` when it does not exist. */
  findById(id: string): Promise<NotificationRecord | null>;
}

/** Shape of the `notifications` table row as returned by PostgREST. */
interface NotificationRow {
  id: string;
  user_id: string | null;
  recipient_email: string | null;
  channel: NotificationChannel;
  kind: string;
  status: NotificationStatus;
  payload: Record<string, unknown> | null;
  created_at: string;
  sent_at: string | null;
}

/** Maps a raw DB row to the camelCase {@link NotificationRecord}. */
function mapRow(row: NotificationRow): NotificationRecord {
  return {
    id: row.id,
    userId: row.user_id,
    recipientEmail: row.recipient_email,
    channel: row.channel,
    kind: row.kind,
    status: row.status,
    payload: row.payload ?? {},
    createdAt: row.created_at,
    sentAt: row.sent_at,
  };
}

/** Config for {@link SupabaseNotificationStore}. */
export interface SupabaseStoreConfig {
  /** Base Supabase URL (`SUPABASE_URL`). */
  readonly supabaseUrl: string;
  /** Service-role key (`SUPABASE_SERVICE_ROLE_KEY`) — bypasses RLS, server-only. */
  readonly serviceRoleKey: string;
  /** Injectable fetch for tests; defaults to the global `fetch`. */
  readonly fetchImpl?: FetchLike;
  /** Clock injection for deterministic `sentAt` timestamps (tests). */
  readonly now?: () => Date;
}

/** The payload key under which the idempotency key is stored/queried. */
const IDEMPOTENCY_PAYLOAD_KEY = 'idempotencyKey';

/**
 * Supabase REST-backed notification store using the service-role key.
 *
 * All reads/writes go through PostgREST (`/rest/v1/notifications`). This bypasses
 * RLS by design — it runs only in trusted server contexts.
 */
export class SupabaseNotificationStore implements NotificationStore {
  private readonly baseUrl: string;
  private readonly serviceRoleKey: string;
  private readonly fetchImpl: FetchLike;
  private readonly now: () => Date;

  constructor(config: SupabaseStoreConfig) {
    this.baseUrl = config.supabaseUrl.replace(/\/$/, '');
    this.serviceRoleKey = config.serviceRoleKey;
    const fallback: FetchLike = (input, init) => fetch(input, init);
    this.fetchImpl = config.fetchImpl ?? fallback;
    this.now = config.now ?? (() => new Date());
  }

  private headers(extra: Record<string, string> = {}): Record<string, string> {
    return {
      apikey: this.serviceRoleKey,
      Authorization: `Bearer ${this.serviceRoleKey}`,
      'Content-Type': 'application/json',
      ...extra,
    };
  }

  async create(input: CreateNotificationInput): Promise<NotificationRecord> {
    const res = await this.fetchImpl(`${this.baseUrl}/rest/v1/notifications`, {
      method: 'POST',
      headers: this.headers({ Prefer: 'return=representation' }),
      body: JSON.stringify({
        user_id: input.userId,
        recipient_email: input.recipientEmail,
        channel: input.channel,
        kind: input.kind,
        status: 'pending',
        payload: input.payload,
      }),
    });
    if (!res.ok) throw new Error(`notifications.create failed: ${res.status}`);
    const rows = (await res.json()) as NotificationRow[];
    const row = rows[0];
    if (!row) throw new Error('notifications.create returned no row');
    return mapRow(row);
  }

  async markSent(
    record: NotificationRecord,
    providerMessageId: string | null,
  ): Promise<NotificationRecord> {
    return this.patch(record.id, {
      status: 'sent',
      sent_at: this.now().toISOString(),
      payload: { ...record.payload, providerMessageId, lastError: null },
    });
  }

  async markFailed(record: NotificationRecord, error: string): Promise<NotificationRecord> {
    const attempts = typeof record.payload.attempts === 'number' ? record.payload.attempts : 0;
    return this.patch(record.id, {
      status: 'failed',
      payload: { ...record.payload, lastError: error, attempts: attempts + 1 },
    });
  }

  private async patch(id: string, patch: Record<string, unknown>): Promise<NotificationRecord> {
    const res = await this.fetchImpl(
      `${this.baseUrl}/rest/v1/notifications?id=eq.${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        headers: this.headers({ Prefer: 'return=representation' }),
        body: JSON.stringify(patch),
      },
    );
    if (!res.ok) throw new Error(`notifications.patch failed: ${res.status}`);
    const rows = (await res.json()) as NotificationRow[];
    const row = rows[0];
    if (!row) throw new Error('notifications.patch returned no row');
    return mapRow(row);
  }

  async findByIdempotencyKey(idempotencyKey: string): Promise<NotificationRecord | null> {
    const filter = `payload->>${IDEMPOTENCY_PAYLOAD_KEY}=eq.${encodeURIComponent(idempotencyKey)}`;
    const cutoff = encodeURIComponent(
      new Date(this.now().getTime() - IDEMPOTENCY_WINDOW_MS).toISOString(),
    );
    const url = `${this.baseUrl}/rest/v1/notifications?${filter}&created_at=gte.${cutoff}&order=created_at.desc&limit=1`;
    const res = await this.fetchImpl(url, { method: 'GET', headers: this.headers() });
    if (!res.ok) throw new Error(`notifications.findByIdempotencyKey failed: ${res.status}`);
    const rows = (await res.json()) as NotificationRow[];
    const row = rows[0];
    return row ? mapRow(row) : null;
  }

  async findById(id: string): Promise<NotificationRecord | null> {
    const url = `${this.baseUrl}/rest/v1/notifications?id=eq.${encodeURIComponent(id)}&limit=1`;
    const res = await this.fetchImpl(url, { method: 'GET', headers: this.headers() });
    if (!res.ok) throw new Error(`notifications.findById failed: ${res.status}`);
    const rows = (await res.json()) as NotificationRow[];
    const row = rows[0];
    return row ? mapRow(row) : null;
  }
}

export { IDEMPOTENCY_PAYLOAD_KEY };
