/**
 * Server-side Cloudflare Turnstile verification (WP-15).
 *
 * Source of truth: `plans/features/security.md` ("Turnstile" — required
 * on signup, login, password reset, and public endpoints).
 *
 * This util verifies a client-issued Turnstile token against Cloudflare's
 * `siteverify` API. It is the SERVER half of the Turnstile contract; the client
 * half is the dashboard `TurnstileSlot` component (apps/dashboard/src/auth).
 *
 * Dev tolerance: when no secret is configured, verification is BYPASSED (returns
 * success with `bypassed: true`) so local/dev auth flows never hard-crash. When a
 * secret IS configured, verification is strictly ENFORCED. The dashboard issues a
 * sentinel bypass token in dev (no site key) which this util accepts only because
 * the secret is likewise absent — the two halves stay consistent.
 *
 * WP-06 (Auth) owns the auth endpoints; they should call {@link requireTurnstile}
 * (or {@link verifyTurnstile} directly) before performing the protected action.
 *
 * SECURITY-HARDENING AUDIT (why nothing in this worker calls it yet): every route
 * in this worker requires a Supabase access token (see `authenticate` in auth.ts),
 * except `/health` (trivial) and `/billing/webhook` (authenticated by Stripe HMAC
 * signature, not bots-and-humans — Turnstile does not apply). Signup, login, and
 * password reset go through SUPABASE AUTH DIRECTLY, not through this worker, so
 * Turnstile enforcement for those flows must be configured in the Supabase Auth
 * captcha settings (Supabase supports Cloudflare Turnstile natively). This util is
 * retained — and tested — for the first genuinely public endpoint this worker adds
 * (per plans/features/security.md: Turnstile is required on public endpoints); any
 * such endpoint MUST call {@link requireTurnstile} before acting.
 */
import type { Env } from './env.js';

/** Cloudflare Turnstile siteverify endpoint. */
const SITEVERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

/** Header the dashboard / clients send the Turnstile token in. */
export const TURNSTILE_TOKEN_HEADER = 'CF-Turnstile-Response';

/** Outcome of a Turnstile verification. */
export interface TurnstileVerifyResult {
  /** Whether the token is considered valid (or verification was bypassed in dev). */
  readonly success: boolean;
  /** `true` when no secret was configured and verification was skipped (dev). */
  readonly bypassed: boolean;
  /** Cloudflare error codes (e.g. `invalid-input-response`), when any. */
  readonly errorCodes: readonly string[];
}

/** Raw shape of Cloudflare's siteverify JSON response. */
interface SiteverifyResponse {
  readonly success: boolean;
  readonly 'error-codes'?: readonly string[];
}

/**
 * Verifies a Turnstile token against Cloudflare.
 *
 * @param token - The token produced by the client widget (or `null`/empty).
 * @param secret - The Turnstile secret. When falsy, verification is bypassed (dev).
 * @param remoteIp - Optional client IP to include in the verification request.
 * @returns A {@link TurnstileVerifyResult}. Network/parse failures resolve to a
 *   non-successful result rather than throwing, so callers can return a clean 4xx.
 */
export async function verifyTurnstile(
  token: string | null | undefined,
  secret: string | undefined,
  remoteIp?: string | null,
): Promise<TurnstileVerifyResult> {
  // Dev bypass: no secret configured ⇒ do not enforce (never hard-crash).
  if (!secret) {
    return { success: true, bypassed: true, errorCodes: [] };
  }

  // Enforced path: a token is required.
  if (!token) {
    return { success: false, bypassed: false, errorCodes: ['missing-input-response'] };
  }

  const form = new URLSearchParams();
  form.set('secret', secret);
  form.set('response', token);
  if (remoteIp) form.set('remoteip', remoteIp);

  try {
    const res = await fetch(SITEVERIFY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form.toString(),
    });
    if (!res.ok) {
      return { success: false, bypassed: false, errorCodes: [`http-${res.status}`] };
    }
    const data = (await res.json()) as SiteverifyResponse;
    return {
      success: data.success === true,
      bypassed: false,
      errorCodes: data['error-codes'] ?? [],
    };
  } catch {
    // Treat infra failures as a verification failure (do not let traffic through).
    return { success: false, bypassed: false, errorCodes: ['internal-error'] };
  }
}

/**
 * Convenience guard for request handlers: extracts the Turnstile token from the
 * request and verifies it. Returns `null` when the request is allowed to proceed,
 * or an error descriptor (HTTP status + message) when it must be rejected.
 *
 * Intended for WP-06 auth endpoints, e.g.:
 *   `const err = await requireTurnstile(request, env); if (err) return json(env, origin, { error: err.message }, err.status);`
 *
 * @param request - The incoming request (token read from {@link TURNSTILE_TOKEN_HEADER}).
 * @param env - Worker env (provides the secret).
 * @param remoteIp - Optional client IP (e.g. `CF-Connecting-IP`).
 */
export async function requireTurnstile(
  request: Request,
  env: Env,
  remoteIp?: string | null,
): Promise<{ readonly status: number; readonly message: string } | null> {
  const token = request.headers.get(TURNSTILE_TOKEN_HEADER);
  const ip = remoteIp ?? request.headers.get('CF-Connecting-IP');
  const result = await verifyTurnstile(token, env.TURNSTILE_SECRET_KEY, ip);
  if (result.success) return null;
  return { status: 403, message: 'turnstile_verification_failed' };
}
