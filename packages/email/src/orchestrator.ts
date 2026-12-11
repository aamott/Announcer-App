/**
 * Notification orchestration (SERVER-ONLY).
 *
 * `sendNotification` is the single entry point that ties persistence and delivery
 * together so every email is, per 09_EMAIL_AND_NOTIFICATIONS.MD:
 *   - logged + auditable: a `notifications` row is written before sending and
 *     updated to `sent`/`failed` afterwards;
 *   - retryable: failures persist the rendered email + error so a later job can
 *     resend via `retryNotification`;
 *   - idempotent: an optional idempotency key prevents duplicate sends.
 *
 * Both the {@link NotificationStore} and {@link EmailTransport} are injected, so
 * the orchestration is fully testable without a database or live provider.
 */
import type { EmailContent, EmailKind } from './types.js';
import type { NotificationRecord, NotificationStore } from './store.js';
import { IDEMPOTENCY_PAYLOAD_KEY } from './store.js';
import type { EmailTransport } from './transport.js';

/** Minimal logger; defaults to a no-op so callers need not provide one. */
export interface Logger {
  info(message: string, meta?: Record<string, unknown>): void;
  error(message: string, meta?: Record<string, unknown>): void;
}

const NOOP_LOGGER: Logger = {
  info: () => undefined,
  error: () => undefined,
};

/** Dependencies for the orchestration. Inject fakes in tests. */
export interface NotificationDeps {
  readonly store: NotificationStore;
  readonly transport: EmailTransport;
  readonly logger?: Logger;
}

/** Parameters for a single notification send. */
export interface SendNotificationParams {
  /**
   * The account the notification belongs to (FK into `notifications.user_id`),
   * or `null` when the recipient has no account (invitation lifecycle emails).
   * The delivery address is always persisted to `notifications.recipient_email`
   * either way, so accountless sends remain logged and auditable.
   */
  readonly userId: string | null;
  /** Recipient email address. */
  readonly to: string;
  /** Notification kind, persisted to `notifications.kind`. */
  readonly kind: EmailKind;
  /** Rendered email content (built by a template). */
  readonly content: EmailContent;
  /**
   * Optional idempotency key. When provided, a prior notification with the same
   * key that already reached `sent` short-circuits the send (deduplicated).
   */
  readonly idempotencyKey?: string;
  /** Extra audit metadata persisted into `notifications.payload`. */
  readonly metadata?: Record<string, unknown>;
}

/** Result of a send (or deduplicated/failed attempt). */
export interface SendNotificationResult {
  readonly notificationId: string;
  /** Final persisted status. */
  readonly status: 'sent' | 'failed';
  /** True when an existing `sent` notification short-circuited this send. */
  readonly deduplicated: boolean;
  /** Provider message id when sent, else `null`. */
  readonly providerMessageId: string | null;
  /** Error message when `status === 'failed'`. */
  readonly error?: string;
}

/**
 * Normalizes an email subject for safe transport and persistence.
 *
 * Defense-in-depth against header injection: CR/LF and other control characters
 * in a subject can split or forge MIME headers at some providers. They carry no
 * legitimate meaning in a single-line subject, so they are collapsed to spaces
 * and the result trimmed. Subjects without control characters or edge whitespace
 * are preserved exactly.
 *
 * @param subject - Raw subject string.
 * @returns The normalized, single-line subject.
 */
export function normalizeSubject(subject: string): string {
  // Implemented as a char scan (no control-char regex literal) so every C0
  // control, CR, LF, and DEL becomes a space. Only control runs are collapsed,
  // so ordinary subjects — including intentional double spaces — pass through
  // unchanged apart from the trim.
  let normalized = '';
  let lastWasControl = false;
  for (const char of subject) {
    const code = char.codePointAt(0) ?? 0;
    const isControl = code < 0x20 || code === 0x7f;
    if (isControl) {
      if (!lastWasControl) normalized += ' ';
    } else {
      normalized += char;
    }
    lastWasControl = isControl;
  }
  return normalized.trim();
}

/** Builds the persisted payload for a notification. */
function buildPayload(params: SendNotificationParams): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    // Persist the rendered email so a retry can resend without re-templating.
    email: {
      to: params.to,
      subject: normalizeSubject(params.content.subject),
      html: params.content.html,
      text: params.content.text,
    },
    ...params.metadata,
  };
  if (params.idempotencyKey !== undefined) {
    payload[IDEMPOTENCY_PAYLOAD_KEY] = params.idempotencyKey;
  }
  return payload;
}

/** Extracts the persisted outbound email from a notification record. */
function emailFromRecord(
  record: NotificationRecord,
): { to: string; subject: string; html: string; text: string } | null {
  const email = record.payload.email;
  if (
    email &&
    typeof email === 'object' &&
    'to' in email &&
    'subject' in email &&
    'html' in email &&
    'text' in email
  ) {
    const e = email as Record<string, unknown>;
    if (
      typeof e.to === 'string' &&
      typeof e.subject === 'string' &&
      typeof e.html === 'string' &&
      typeof e.text === 'string'
    ) {
      return { to: e.to, subject: e.subject, html: e.html, text: e.text };
    }
  }
  return null;
}

/**
 * Attempts delivery for an already-persisted (pending/failed) notification record
 * and updates its status accordingly.
 */
async function attemptDelivery(
  deps: NotificationDeps,
  record: NotificationRecord,
): Promise<SendNotificationResult> {
  const logger = deps.logger ?? NOOP_LOGGER;
  const email = emailFromRecord(record);
  if (!email) {
    const error = 'notification payload is missing a valid email body';
    await deps.store.markFailed(record, error);
    logger.error('email.send.invalid_payload', { notificationId: record.id });
    return {
      notificationId: record.id,
      status: 'failed',
      deduplicated: false,
      providerMessageId: null,
      error,
    };
  }

  try {
    // Normalize at the transport boundary too: rows persisted before subject
    // normalization existed may still hold raw CR/LF/control characters.
    const result = await deps.transport.send({
      ...email,
      subject: normalizeSubject(email.subject),
    });
    const sent = await deps.store.markSent(record, result.id);
    logger.info('email.send.ok', {
      notificationId: sent.id,
      kind: sent.kind,
      provider: result.provider,
    });
    return {
      notificationId: sent.id,
      status: 'sent',
      deduplicated: false,
      providerMessageId: result.id,
    };
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    const failed = await deps.store.markFailed(record, error);
    logger.error('email.send.failed', { notificationId: failed.id, kind: failed.kind, error });
    // Do not rethrow: the failed row persists so the send is retryable.
    return {
      notificationId: failed.id,
      status: 'failed',
      deduplicated: false,
      providerMessageId: null,
      error,
    };
  }
}

/**
 * Persists, then sends, a notification.
 *
 * @param deps - Injected store + transport (+ optional logger).
 * @param params - Recipient, kind, rendered content, and optional idempotency key.
 * @returns The final result, including whether the send was deduplicated.
 */
export async function sendNotification(
  deps: NotificationDeps,
  params: SendNotificationParams,
): Promise<SendNotificationResult> {
  // Idempotency: if a prior notification with this key already sent, do nothing.
  if (params.idempotencyKey !== undefined) {
    const existing = await deps.store.findByIdempotencyKey(params.idempotencyKey);
    if (existing) {
      if (existing.status === 'sent') {
        const providerMessageId =
          typeof existing.payload.providerMessageId === 'string'
            ? existing.payload.providerMessageId
            : null;
        return {
          notificationId: existing.id,
          status: 'sent',
          deduplicated: true,
          providerMessageId,
        };
      }
      // A pending/failed row exists for this key: retry it rather than duplicate.
      return attemptDelivery(deps, existing);
    }
  }

  const record = await deps.store.create({
    userId: params.userId,
    recipientEmail: params.to,
    channel: 'email',
    kind: params.kind,
    payload: buildPayload(params),
  });
  return attemptDelivery(deps, record);
}

/**
 * Retries delivery of a previously-persisted notification by id.
 *
 * Safe to call on a `sent` notification (returns a deduplicated result without
 * resending). Intended for a background retry job over `failed`/`pending` rows.
 *
 * @param deps - Injected store + transport.
 * @param notificationId - The notification to retry.
 */
export async function retryNotification(
  deps: NotificationDeps,
  notificationId: string,
): Promise<SendNotificationResult> {
  const record = await deps.store.findById(notificationId);
  if (!record) throw new Error(`notification ${notificationId} not found`);
  if (record.status === 'sent') {
    const providerMessageId =
      typeof record.payload.providerMessageId === 'string'
        ? record.payload.providerMessageId
        : null;
    return { notificationId: record.id, status: 'sent', deduplicated: true, providerMessageId };
  }
  return attemptDelivery(deps, record);
}
