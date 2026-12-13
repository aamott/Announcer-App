/**
 * Email transport adapters (SERVER-ONLY).
 *
 * The {@link EmailTransport} interface decouples the orchestration layer from any
 * concrete provider so it can be mocked in tests. {@link ResendTransport} is the
 * production adapter (Resend HTTP API, `fetch`-based so it runs in Cloudflare
 * Workers). {@link NoopTransport} is used when no credentials are configured.
 *
 * NEVER import this into browser bundles: it carries the Resend API key.
 */
import { EmailConfigError, EmailSendError } from './types.js';
import type { EmailDeliveryResult, OutboundEmail } from './types.js';

/** Provider-agnostic email sender. Inject a fake in tests. */
export interface EmailTransport {
  /**
   * Delivers a single email.
   *
   * @param message - The fully-rendered outbound email.
   * @returns The delivery result (provider message id when available).
   * @throws {EmailSendError} When the provider rejects the send.
   * @throws {EmailConfigError} When the transport is not configured to send.
   */
  send(message: OutboundEmail): Promise<EmailDeliveryResult>;
}

/** Minimal subset of the global `fetch` signature the transport relies on. */
export type FetchLike = (input: string, init: RequestInit) => Promise<Response>;

/** Configuration for {@link ResendTransport}. */
export interface ResendTransportConfig {
  /** Resend API key (`RESEND_API_KEY`). */
  readonly apiKey: string;
  /** Default sender address (`EMAIL_FROM`), used when a message omits `from`. */
  readonly from: string;
  /** Injectable fetch for tests; defaults to the global `fetch`. */
  readonly fetchImpl?: FetchLike;
  /** Override the Resend endpoint (tests only). */
  readonly endpoint?: string;
}

const RESEND_ENDPOINT = 'https://api.resend.com/emails';

/**
 * Production transport backed by the Resend HTTP API.
 *
 * Constructing this with an empty `apiKey` or `from` throws {@link EmailConfigError}
 * so misconfiguration fails fast and visibly rather than silently dropping mail.
 */
export class ResendTransport implements EmailTransport {
  private readonly apiKey: string;
  private readonly from: string;
  private readonly fetchImpl: FetchLike;
  private readonly endpoint: string;

  constructor(config: ResendTransportConfig) {
    if (!config.apiKey) throw new EmailConfigError('ResendTransport requires a non-empty apiKey.');
    if (!config.from)
      throw new EmailConfigError('ResendTransport requires a non-empty from address.');
    this.apiKey = config.apiKey;
    this.from = config.from;
    this.endpoint = config.endpoint ?? RESEND_ENDPOINT;
    // Bind to avoid `Illegal invocation` when the global fetch is passed by ref.
    const fallback: FetchLike = (input, init) => fetch(input, init);
    this.fetchImpl = config.fetchImpl ?? fallback;
  }

  async send(message: OutboundEmail): Promise<EmailDeliveryResult> {
    const body = {
      from: message.from ?? this.from,
      to: message.to,
      subject: message.subject,
      html: message.html,
      text: message.text,
    };

    let res: Response;
    try {
      res = await this.fetchImpl(this.endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json',
          ...(message.idempotencyKey ? { 'Idempotency-Key': message.idempotencyKey } : {}),
        },
        body: JSON.stringify(body),
      });
    } catch (err) {
      // Network-level failure: surface as a typed, retryable send error.
      const reason = err instanceof Error ? err.message : String(err);
      throw new EmailSendError(`Resend request failed: ${reason}`);
    }

    if (!res.ok) {
      const detail = await safeReadText(res);
      throw new EmailSendError(`Resend send failed (${res.status}): ${detail}`, res.status);
    }

    const json = (await res.json().catch(() => null)) as { id?: string } | null;
    return { id: json?.id ?? null, provider: 'resend' };
  }
}

/** Reads a response body as text without throwing (best-effort for error detail). */
async function safeReadText(res: Response): Promise<string> {
  try {
    return await res.text();
  } catch {
    return '<no body>';
  }
}

/**
 * No-op transport used when email is not configured (e.g. local dev without a
 * Resend key). It does not send anything and reports a `noop` provider so callers
 * can detect that delivery was skipped rather than completed.
 */
export class NoopTransport implements EmailTransport {
  async send(_message: OutboundEmail): Promise<EmailDeliveryResult> {
    return { id: null, provider: 'noop' };
  }
}

/** Environment values the transport factory reads. */
export interface EmailEnv {
  readonly RESEND_API_KEY?: string | undefined;
  readonly EMAIL_FROM?: string | undefined;
}

/**
 * Builds the appropriate transport from environment values.
 *
 * Returns a {@link ResendTransport} when both `RESEND_API_KEY` and `EMAIL_FROM`
 * are present, otherwise a {@link NoopTransport}. This lets the package run (and
 * tests pass) when credentials are absent, while still sending in production.
 *
 * @param env - Object exposing `RESEND_API_KEY` / `EMAIL_FROM`.
 * @param fetchImpl - Optional fetch override (tests).
 */
export function transportFromEnv(env: EmailEnv, fetchImpl?: FetchLike): EmailTransport {
  const apiKey = env.RESEND_API_KEY?.trim();
  const from = env.EMAIL_FROM?.trim();
  if (!apiKey || !from) return new NoopTransport();
  return new ResendTransport(fetchImpl ? { apiKey, from, fetchImpl } : { apiKey, from });
}

/** Whether the environment has the credentials needed to actually send email. */
export function isEmailConfigured(env: EmailEnv): boolean {
  return Boolean(env.RESEND_API_KEY?.trim() && env.EMAIL_FROM?.trim());
}
