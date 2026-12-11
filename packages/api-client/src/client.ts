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
let cachedEnv: SupabaseEnv | null = null;

/**
 * Creates (and memoizes) a browser Supabase client.
 *
 * The memoized client is bound to the first env it is created with. Calling
 * again with the same url/anonKey returns the same client; calling with a
 * DIFFERENT env throws loudly rather than silently returning a client pointed
 * at the wrong project (which would mask configuration bugs).
 *
 * @param env - Public Supabase URL + anon key (from Vite env).
 * @returns A configured Supabase client.
 */
export function getSupabaseClient(env: SupabaseEnv): SupabaseClient {
  if (cached && cachedEnv) {
    if (cachedEnv.url !== env.url || cachedEnv.anonKey !== env.anonKey) {
      throw new Error(
        'getSupabaseClient was already initialized with a different Supabase url/anonKey.',
      );
    }
    return cached;
  }
  cached = createClient(env.url, env.anonKey, {
    auth: { persistSession: true, autoRefreshToken: true },
  });
  // Copy the env shape: a mutable caller-owned object must not retroactively
  // change the identity the singleton is bound to.
  cachedEnv = { url: env.url, anonKey: env.anonKey };
  return cached;
}
