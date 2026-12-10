/**
 * Test-only Supabase Auth admin helpers for disposable E2E accounts.
 *
 * These helpers always go through the dev-project guard before using the
 * service role. They exist so critical-path specs can provision isolated,
 * confirmed users without weakening production signup or turning test accounts
 * into shared mutable fixtures.
 */
import { readE2eEnv, requireDevProject } from '../../scripts/ensure-e2e-users.mjs';

/** Guarded dev-project service context for isolated fixture setup/assertions. */
export function e2eServiceContext(): {
  readonly url: string;
  readonly serviceKey: string;
  readonly headers: Record<string, string>;
} {
  const env = readE2eEnv();
  if (!env) throw new Error('Missing .env.e2e for disposable E2E user setup.');
  const { url, serviceKey } = requireDevProject(env);
  return {
    url,
    serviceKey,
    headers: {
      apikey: serviceKey,
      authorization: `Bearer ${serviceKey}`,
      'content-type': 'application/json',
    },
  };
}

/** Creates a confirmed disposable account through the dev Auth admin API. */
export async function createConfirmedTestUser(
  email: string,
  password: string,
  displayName = 'E2E User',
): Promise<string> {
  const { url, serviceKey } = e2eServiceContext();
  const response = await fetch(`${url}/auth/v1/admin/users`, {
    method: 'POST',
    headers: {
      apikey: serviceKey,
      authorization: `Bearer ${serviceKey}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      email,
      password,
      email_confirm: true,
      user_metadata: { display_name: displayName },
    }),
  });
  const body = (await response.json().catch(() => null)) as { id?: string } | null;
  if (!response.ok || !body?.id) {
    throw new Error(`Could not create the confirmed E2E user (HTTP ${response.status}).`);
  }
  return body.id;
}

/** Best-effort Auth cleanup for a unique disposable account. */
export async function deleteAuthUser(userId: string): Promise<void> {
  const { url, serviceKey } = e2eServiceContext();
  await fetch(`${url}/auth/v1/admin/users/${encodeURIComponent(userId)}`, {
    method: 'DELETE',
    headers: { apikey: serviceKey, authorization: `Bearer ${serviceKey}` },
  });
}
