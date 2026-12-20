/**
 * Request authentication for the API worker.
 *
 * Production: verifies the caller's Supabase access token via the Auth API and
 * returns the authenticated user. Dev: when ALLOW_DEV_AUTH === "true", an
 * `X-Dev-User-Id` header may stand in for a real session (used by the dashboard
 * before WP-06 lands). This bypass is OFF in production.
 */
import type { Env } from './env.js';

export interface AuthUser {
  readonly id: string;
  readonly email: string | null;
  readonly emailConfirmed?: boolean;
  readonly emailVerified?: boolean;
}

/**
 * Resolves the authenticated user for a request, or `null` if unauthenticated.
 *
 * @param request - Incoming request.
 * @param env - Worker env (Supabase creds + dev flag).
 */
export async function authenticate(request: Request, env: Env): Promise<AuthUser | null> {
  if (env.ALLOW_DEV_AUTH === 'true') {
    const devId = request.headers.get('X-Dev-User-Id');
    if (devId) return { id: devId, email: null };
  }

  const authz = request.headers.get('Authorization');
  const token = authz?.startsWith('Bearer ') ? authz.slice(7) : null;
  if (!token) return null;

  const base = env.SUPABASE_URL.replace(/\/$/, '');
  const res = await fetch(`${base}/auth/v1/user`, {
    headers: { apikey: env.SUPABASE_ANON_KEY, Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return null;
  const user = (await res.json()) as {
    id?: string;
    email?: string;
    email_confirmed_at?: string;
    new_email?: string;
  };
  if (!user.id) return null;
  return {
    id: user.id,
    email: user.email ?? null,
    emailConfirmed: Boolean(user.email_confirmed_at && !user.new_email),
    // Verified-at-least-once: a pending `new_email` does not un-verify the
    // account. The strict `emailConfirmed` stays for flows (invitations, OAuth
    // consent) that must not act while an email change is unconfirmed.
    emailVerified: Boolean(user.email_confirmed_at),
  };
}
