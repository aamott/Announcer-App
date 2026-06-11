/**
 * Dashboard-side analytics service (WP-10).
 *
 * Thin wrapper that resolves the browser Supabase client and delegates to the
 * typed, read-only `usage_events` access in `@announceit/api-client`. Reads run
 * with the caller's anon session; RLS is the authoritative visibility layer.
 *
 * Analytics is INFORMATIONAL only — never the billing source of truth (Stripe
 * is). This service intentionally exposes no write paths.
 */
import { listUsageViews, type UsageQuery, type UsageView } from '@announceit/api-client';
import { getDashboardSupabase } from '../auth/supabaseClient.js';
import { WidgetsUnavailableError } from '../widgets/widgetsApi.js';

/**
 * Returns the configured Supabase client or throws a user-actionable error.
 *
 * Reuses {@link WidgetsUnavailableError} so the dashboard surfaces a single,
 * consistent "storage not configured" message across widget + analytics reads.
 */
function requireClient() {
  const client = getDashboardSupabase();
  if (!client) throw new WidgetsUnavailableError();
  return client;
}

/** Loads usage views (optionally scoped to one widget / time window). */
export function listUsage(query: UsageQuery = {}): Promise<UsageView[]> {
  return listUsageViews(requireClient(), query);
}
