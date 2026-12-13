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

/** In-memory {@link NotificationStore} for tests with an injectable clock. */
export class InMemoryNotificationStore implements NotificationStore {
  private readonly rows = new Map<string, NotificationRecord>();
  private readonly now: () => Date;

  constructor(options: { now?: () => Date } = {}) {
    this.now = options.now ?? (() => new Date('2026-01-01T00:00:00.000Z'));
  }

  /** All persisted records, in insertion order (read-only snapshot). */
  all(): readonly NotificationRecord[] {
    return [...this.rows.values()];
  }

  async create(input: CreateNotificationInput) {
    const key = input.payload[IDEMPOTENCY_PAYLOAD_KEY];
    const now = this.now().getTime();
    if (typeof key === 'string') {
      const existing = [...this.rows.values()]
        .reverse()
        .find(
          (record) =>
            record.payload[IDEMPOTENCY_PAYLOAD_KEY] === key &&
            Date.parse(record.createdAt) >= now - IDEMPOTENCY_WINDOW_MS,
        );
      if (existing) return { record: existing, created: false };
    }
    const record: NotificationRecord = {
      id: crypto.randomUUID(),
      userId: input.userId,
      recipientEmail: input.recipientEmail,
      channel: input.channel,
      kind: input.kind,
      status: 'pending',
      payload: { ...input.payload },
      createdAt: this.now().toISOString(),
      sentAt: null,
      deliveryAttempts: 1,
      nextAttemptAt: new Date(now + 20 * 60_000).toISOString(),
    };
    this.rows.set(record.id, record);
    return { record, created: true };
  }

  async markSent(
    record: NotificationRecord,
    providerMessageId: string | null,
  ): Promise<NotificationRecord> {
    const updated: NotificationRecord = {
      ...record,
      status: 'sent',
      sentAt: this.now().toISOString(),
      nextAttemptAt: null,
      payload: { ...record.payload, providerMessageId, lastError: null },
    };
    this.rows.set(record.id, updated);
    return updated;
  }

  async markFailed(record: NotificationRecord, error: string, retryable = true): Promise<void> {
    const updated: NotificationRecord = {
      ...record,
      status: 'failed',
      nextAttemptAt: retryable ? record.nextAttemptAt : null,
      payload: { ...record.payload, lastError: error, attempts: record.deliveryAttempts },
    };
    this.rows.set(record.id, updated);
  }

  async claimRetries(notificationId?: string): Promise<NotificationRecord[]> {
    const now = this.now().getTime();
    return this.all()
      .filter((record) => {
        const due = record.nextAttemptAt !== null && Date.parse(record.nextAttemptAt) <= now;
        const eligible = notificationId
          ? record.id === notificationId && (due || record.status === 'failed')
          : due;
        return record.status !== 'sent' && record.deliveryAttempts < 4 && eligible;
      })
      .sort((a, b) => String(a.nextAttemptAt).localeCompare(String(b.nextAttemptAt)))
      .slice(0, 2)
      .map((record) => {
        const delay = [20, 240, 1_440][record.deliveryAttempts];
        const next: NotificationRecord = {
          ...record,
          status: 'pending',
          deliveryAttempts: record.deliveryAttempts + 1,
          nextAttemptAt: delay === undefined ? null : new Date(now + delay * 60_000).toISOString(),
        };
        this.rows.set(record.id, next);
        return next;
      });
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
