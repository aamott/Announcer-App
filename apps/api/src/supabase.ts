/**
 * Supabase REST access for the API worker (service role; bypasses RLS).
 * `fetch`-only so it runs in Workers. Server-only — never ships to the browser.
 */
import type { SubscriptionStatus, Tier } from '@announceit/types';
import type { Env } from './env.js';
import { createPostgrestClient } from './postgrest.js';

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

async function findSubscriptionBy(
  env: Env,
  column: 'user_id' | 'stripe_customer_id' | 'stripe_subscription_id',
  value: string,
  action: string,
): Promise<SubscriptionRow | null> {
  const rows = await createPostgrestClient(env).getRows<SubscriptionRow>(
    `subscriptions?${column}=eq.${encodeURIComponent(value)}&limit=1`,
    action,
  );
  return rows[0] ?? null;
}

/** Fetches the subscription row for a user, or `null`. */
export function getSubscription(env: Env, userId: string): Promise<SubscriptionRow | null> {
  return findSubscriptionBy(env, 'user_id', userId, 'getSubscription');
}

/** Fetches the subscription row for a Stripe customer id, or `null`. */
export function getSubscriptionByStripeCustomer(
  env: Env,
  stripeCustomerId: string,
): Promise<SubscriptionRow | null> {
  return findSubscriptionBy(
    env,
    'stripe_customer_id',
    stripeCustomerId,
    'getSubscriptionByStripeCustomer',
  );
}

/** Fetches the subscription row for a Stripe subscription id, or `null`. */
export function getSubscriptionByStripeSubscription(
  env: Env,
  stripeSubscriptionId: string,
): Promise<SubscriptionRow | null> {
  return findSubscriptionBy(
    env,
    'stripe_subscription_id',
    stripeSubscriptionId,
    'getSubscriptionByStripeSubscription',
  );
}

/** Ensures a subscription row exists for the user (default free), returns it. */
export async function ensureSubscription(env: Env, userId: string): Promise<SubscriptionRow> {
  const existing = await getSubscription(env, userId);
  if (existing) return existing;
  const res = await createPostgrestClient(env).request(
    'subscriptions',
    'ensureSubscription',
    {
      method: 'POST',
      body: JSON.stringify({ user_id: userId, tier: 'free', status: 'active' }),
    },
    { Prefer: 'return=representation,resolution=merge-duplicates' },
  );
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
  const res = await createPostgrestClient(env).request(
    `subscriptions?user_id=eq.${encodeURIComponent(userId)}`,
    'updateSubscription',
    {
      method: 'PATCH',
      body: JSON.stringify(patch),
    },
    { Prefer: 'return=representation' },
  );
  const rows = (await res.json()) as SubscriptionRow[];
  const row = rows[0];
  if (!row) throw new Error('updateSubscription returned no row');
  return row;
}

/** Returns the ids of widgets owned by a user. */
export async function getOwnedWidgetIds(env: Env, userId: string): Promise<string[]> {
  const rows = await createPostgrestClient(env).getRows<{ id: string }>(
    `widgets?owner_id=eq.${encodeURIComponent(userId)}&select=id`,
    'getOwnedWidgetIds',
  );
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
  const inList = `(${widgetIds.map(encodeURIComponent).join(',')})`;
  const rows = await createPostgrestClient(env).getRows<{ view_count: number }>(
    `usage_events?widget_id=in.${inList}` +
      `&occurred_at=gte.${encodeURIComponent(sinceIso)}&select=view_count`,
    'sumViewsSince',
  );
  return rows.reduce((acc, r) => acc + r.view_count, 0);
}
