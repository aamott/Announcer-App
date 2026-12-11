/**
 * Dashboard-scoped Supabase client accessor.
 *
 * Wraps the shared factory in `@announceit/api-client` and reads the public env
 * exposed by Vite. Unlike the factory (which requires a valid env), this resolves
 * to `null` when the env is absent (e.g. in unit tests or a misconfigured dev
 * shell) so the session bootstrap can degrade gracefully to "unauthenticated"
 * instead of throwing at module load.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { getSupabaseClient } from '@announceit/api-client';

let resolved: SupabaseClient | null | undefined;

/**
 * Returns the memoized browser Supabase client, or `null` when the public
 * Supabase env (`VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`) is missing.
 */
export function getDashboardSupabase(): SupabaseClient | null {
  if (resolved !== undefined) return resolved;

  const url = import.meta.env.VITE_SUPABASE_URL;
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    // No public config — operate in a signed-out state (tests / unconfigured dev).
    resolved = null;
    return resolved;
  }

  resolved = getSupabaseClient({ url, anonKey });
  return resolved;
}

/** The absolute URL Supabase should redirect back to after an email/OAuth flow. */
export function authRedirectUrl(path: string): string | undefined {
  if (typeof window === 'undefined') return undefined;
  return new URL(path, window.location.origin).toString();
}
