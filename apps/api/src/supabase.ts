/**
 * Supabase REST access for the API worker (service role; bypasses RLS).
 * `fetch`-only so it runs in Workers. Server-only — never ships to the browser.
 */
import type { SubscriptionStatus, Tier } from '@announceit/types';
import type { Env } from './env.js';

export interface SubscriptionRow {
  user_id: string;
  tier: Tier;
  status: SubscriptionStatus;
  stripe_subscription_id: string | null;
  stripe_customer_id: string | null;
  payg_enabled: boolean;
  spending_cap_cents: number | null;
  current_period_start: string;
  current_period_end: string;
}

function headers(env: Env, extra: Record<string, string> = {}): Record<string, string> {
  return {
    apikey: env.SUPABASE_SERVICE_ROLE_KEY,
    Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
    'Content-Type': 'application/json',
    ...extra,
  };
}

/** Fetches the subscription row for a user, or `null`. */
export async function getSubscription(env: Env, userId: string): Promise<SubscriptionRow | null> {
  const url = `${env.SUPABASE_URL}/rest/v1/subscriptions?user_id=eq.${userId}&limit=1`;
  const res = await fetch(url, { headers: headers(env) });
  if (!res.ok) throw new Error(`getSubscription failed: ${res.status}`);
  const rows = (await res.json()) as SubscriptionRow[];
  return rows[0] ?? null;
}

/** Fetches the subscription row for a Stripe customer id, or `null`. */
export async function getSubscriptionByStripeCustomer(
  env: Env,
  stripeCustomerId: string,
): Promise<SubscriptionRow | null> {
  const url = `${env.SUPABASE_URL}/rest/v1/subscriptions?stripe_customer_id=eq.${stripeCustomerId}&limit=1`;
  const res = await fetch(url, { headers: headers(env) });
  if (!res.ok) throw new Error(`getSubscriptionByStripeCustomer failed: ${res.status}`);
  const rows = (await res.json()) as SubscriptionRow[];
  return rows[0] ?? null;
}

/** Fetches the subscription row for a Stripe subscription id, or `null`. */
export async function getSubscriptionByStripeSubscription(
  env: Env,
  stripeSubscriptionId: string,
): Promise<SubscriptionRow | null> {
  const url = `${env.SUPABASE_URL}/rest/v1/subscriptions?stripe_subscription_id=eq.${stripeSubscriptionId}&limit=1`;
  const res = await fetch(url, { headers: headers(env) });
  if (!res.ok) throw new Error(`getSubscriptionByStripeSubscription failed: ${res.status}`);
  const rows = (await res.json()) as SubscriptionRow[];
  return rows[0] ?? null;
}

/** Ensures a subscription row exists for the user (default free), returns it. */
export async function ensureSubscription(env: Env, userId: string): Promise<SubscriptionRow> {
  const existing = await getSubscription(env, userId);
  if (existing) return existing;
  const res = await fetch(`${env.SUPABASE_URL}/rest/v1/subscriptions`, {
    method: 'POST',
    headers: headers(env, { Prefer: 'return=representation,resolution=merge-duplicates' }),
    body: JSON.stringify({ user_id: userId, tier: 'free', status: 'active' }),
  });
  if (!res.ok) throw new Error(`ensureSubscription failed: ${res.status}`);
  const rows = (await res.json()) as SubscriptionRow[];
  const row = rows[0];
  if (row) return row;
  const refetched = await getSubscription(env, userId);
  if (!refetched) throw new Error('ensureSubscription could not create row');
  return refetched;
}

/** Patches a user's subscription row and returns the updated row. */
export async function updateSubscription(
  env: Env,
  userId: string,
  patch: Partial<Omit<SubscriptionRow, 'user_id'>>,
): Promise<SubscriptionRow> {
  const url = `${env.SUPABASE_URL}/rest/v1/subscriptions?user_id=eq.${userId}`;
  const res = await fetch(url, {
    method: 'PATCH',
    headers: headers(env, { Prefer: 'return=representation' }),
    body: JSON.stringify(patch),
  });
  if (!res.ok) throw new Error(`updateSubscription failed: ${res.status}`);
  const rows = (await res.json()) as SubscriptionRow[];
  const row = rows[0];
  if (!row) throw new Error('updateSubscription returned no row');
  return row;
}

/** Returns the ids of widgets owned by a user. */
export async function getOwnedWidgetIds(env: Env, userId: string): Promise<string[]> {
  const url = `${env.SUPABASE_URL}/rest/v1/widgets?owner_id=eq.${userId}&select=id`;
  const res = await fetch(url, { headers: headers(env) });
  if (!res.ok) throw new Error(`getOwnedWidgetIds failed: ${res.status}`);
  const rows = (await res.json()) as Array<{ id: string }>;
  return rows.map((r) => r.id);
}

/**
 * Sums recorded views across the given widgets since a timestamp. This is the
 * informational usage figure used for spending-state display; Stripe remains the
 * billing source of truth.
 */
export async function sumViewsSince(
  env: Env,
  widgetIds: readonly string[],
  sinceIso: string,
): Promise<number> {
  if (widgetIds.length === 0) return 0;
  const inList = `(${widgetIds.join(',')})`;
  const url =
    `${env.SUPABASE_URL}/rest/v1/usage_events?widget_id=in.${inList}` +
    `&occurred_at=gte.${encodeURIComponent(sinceIso)}&select=view_count`;
  const res = await fetch(url, { headers: headers(env) });
  if (!res.ok) throw new Error(`sumViewsSince failed: ${res.status}`);
  const rows = (await res.json()) as Array<{ view_count: number }>;
  return rows.reduce((acc, r) => acc + r.view_count, 0);
}
