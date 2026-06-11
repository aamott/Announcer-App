/**
 * Supabase client factory shared by the dashboard and admin apps.
 *
 * Only the anon key is used in the browser; RLS enforces access. The service
 * role key must NEVER reach the client and is used only by trusted server
 * contexts (the widget runtime worker, Stripe webhooks).
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export interface SupabaseEnv {
  readonly url: string;
  readonly anonKey: string;
}

let cached: SupabaseClient | null = null;

/**
 * Creates (and memoizes) a browser Supabase client.
 *
 * @param env - Public Supabase URL + anon key (from Vite env).
 * @returns A configured Supabase client.
 */
export function getSupabaseClient(env: SupabaseEnv): SupabaseClient {
  if (cached) return cached;
  cached = createClient(env.url, env.anonKey, {
    auth: { persistSession: true, autoRefreshToken: true },
  });
  return cached;
}

/** Reads the public Supabase env from Vite's `import.meta.env`. */
export function readViteSupabaseEnv(env: Record<string, string | undefined>): SupabaseEnv {
  const url = env['VITE_SUPABASE_URL'];
  const anonKey = env['VITE_SUPABASE_ANON_KEY'];
  if (!url || !anonKey) {
    throw new Error('Missing VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY');
  }
  return { url, anonKey };
}
