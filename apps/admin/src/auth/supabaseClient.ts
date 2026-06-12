/**
 * Supabase client for the admin app.
 *
 * Uses the same anon-key browser client as the dashboard. The admin check is
 * enforced SERVER-SIDE by the API worker's `requireAdmin()`, never by the
 * client. This module only handles authentication (sign in/out/session).
 */
import { createClient, type SupabaseClient, type Session } from '@supabase/supabase-js';

let cached: SupabaseClient | null = null;

/** Lazily creates the Supabase client from Vite env vars. */
export function getAdminSupabase(): SupabaseClient | null {
  if (cached) return cached;
  const url = import.meta.env['VITE_SUPABASE_URL'] as string | undefined;
  const anonKey = import.meta.env['VITE_SUPABASE_ANON_KEY'] as string | undefined;
  if (!url || !anonKey) return null;
  cached = createClient(url, anonKey, {
    auth: { persistSession: true, autoRefreshToken: true },
  });
  return cached;
}

/** Signs in with email + password. */
export async function signIn(
  email: string,
  password: string,
): Promise<{ session: Session | null; error: string | null }> {
  const client = getAdminSupabase();
  if (!client) return { session: null, error: 'Supabase not configured.' };
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error) return { session: null, error: error.message };
  return { session: data.session, error: null };
}

/** Signs the current user out. */
export async function signOut(): Promise<void> {
  const client = getAdminSupabase();
  if (client) await client.auth.signOut();
}

/** Returns the current Supabase session (if any). */
export async function getSession(): Promise<Session | null> {
  const client = getAdminSupabase();
  if (!client) return null;
  const { data } = await client.auth.getSession();
  return data.session;
}

/** Returns the bearer token for authenticated API calls. */
export async function getAccessToken(): Promise<string | null> {
  const session = await getSession();
  return session?.access_token ?? null;
}
