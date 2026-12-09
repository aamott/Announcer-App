/**
 * Test helpers for `@announceit/email`, exported via `@announceit/email/testing`.
 *
 * Consumers (WP-06/09/11) can reuse {@link InMemoryNotificationStore} and
 * {@link RecordingTransport} in their own tests so they never need a live DB or
 * the Resend API. Not for production use.
 */
import type { CreateNotificationInput, NotificationRecord, NotificationStore } from './store.js';
import { IDEMPOTENCY_PAYLOAD_KEY, IDEMPOTENCY_WINDOW_MS } from './store.js';
import type { EmailTransport } from './transport.js';
import { EmailSendError } from './types.js';
import type { EmailDeliveryResult, OutboundEmail } from './types.js';

/** In-memory {@link NotificationStore} for tests. Deterministic ids + clock. */
export class InMemoryNotificationStore implements NotificationStore {
  private readonly rows = new Map<string, NotificationRecord>();
  private seq = 0;
  private readonly now: () => Date;

  constructor(options: { now?: () => Date } = {}) {
    this.now = options.now ?? (() => new Date('2026-01-01T00:00:00.000Z'));
  }

  /** All persisted records, in insertion order (read-only snapshot). */
  all(): readonly NotificationRecord[] {
    return [...this.rows.values()];
  }

  async create(input: CreateNotificationInput): Promise<NotificationRecord> {
    this.seq += 1;
    const record: NotificationRecord = {
      id: `ntf_${this.seq}`,
      userId: input.userId,
      recipientEmail: input.recipientEmail,
      channel: input.channel,
      kind: input.kind,
      status: 'pending',
      payload: { ...input.payload },
      createdAt: this.now().toISOString(),
      sentAt: null,
    };
    this.rows.set(record.id, record);
    return record;
  }

  async markSent(
    record: NotificationRecord,
    providerMessageId: string | null,
  ): Promise<NotificationRecord> {
    const updated: NotificationRecord = {
      ...record,
      status: 'sent',
      sentAt: this.now().toISOString(),
      payload: { ...record.payload, providerMessageId, lastError: null },
    };
    this.rows.set(record.id, updated);
    return updated;
  }

  async markFailed(record: NotificationRecord, error: string): Promise<NotificationRecord> {
    const attempts = typeof record.payload.attempts === 'number' ? record.payload.attempts : 0;
    const updated: NotificationRecord = {
      ...record,
      status: 'failed',
      payload: { ...record.payload, lastError: error, attempts: attempts + 1 },
    };
    this.rows.set(record.id, updated);
    return updated;
  }

  async findByIdempotencyKey(idempotencyKey: string): Promise<NotificationRecord | null> {
    const cutoff = this.now().getTime() - IDEMPOTENCY_WINDOW_MS;
    for (const record of this.rows.values()) {
      const fresh = Date.parse(record.createdAt) >= cutoff;
      if (fresh && record.payload[IDEMPOTENCY_PAYLOAD_KEY] === idempotencyKey) return record;
    }
    return null;
  }

  async findById(id: string): Promise<NotificationRecord | null> {
    return this.rows.get(id) ?? null;
  }
}

/** Transport that records every message and (optionally) fails on demand. */
export class RecordingTransport implements EmailTransport {
  /** All messages handed to {@link send}, including failed attempts. */
  readonly sent: OutboundEmail[] = [];
  private failTimes: number;
  private readonly messageId: string;

  /**
   * @param options.failFirst - Number of leading attempts that should throw an
   *   {@link EmailSendError} before succeeding (simulates a transient outage).
   * @param options.messageId - Provider id returned on success.
   */
  constructor(options: { failFirst?: number; messageId?: string } = {}) {
    this.failTimes = options.failFirst ?? 0;
    this.messageId = options.messageId ?? 'msg_test';
  }

  async send(message: OutboundEmail): Promise<EmailDeliveryResult> {
    this.sent.push(message);
    if (this.failTimes > 0) {
      this.failTimes -= 1;
      throw new EmailSendError('simulated transient failure', 503);
    }
    return { id: this.messageId, provider: 'resend' };
  }
}
