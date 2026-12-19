/**
 * Supabase REST access for the API worker (service role; bypasses RLS).
 * `fetch`-only so it runs in Workers. Server-only — never ships to the browser.
 */
import type { PaidTier, SubscriptionStatus, Tier } from '@announceit/types';
import type { Env } from './env.js';
import { createPostgrestClient } from './postgrest.js';

export interface SubscriptionRow {
  user_id: string;
  tier: Tier;
  status: SubscriptionStatus;
  stripe_subscription_id: string | null;
  stripe_customer_id: string | null;
  payg_enabled: boolean;
  payg_consented_at?: string | null;
  spending_cap_cents: number | null;
  current_period_start: string;
  current_period_end: string;
  mirror_revision: number;
  stripe_checkout_attempt?: CheckoutAttempt | null;
}

export interface CheckoutAttempt {
  readonly id: string;
  readonly tier: PaidTier;
  readonly priceId: string;
  readonly expiresAt: number;
  readonly returnUrl: string;
  readonly sessionId?: string;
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
    'subscriptions?on_conflict=user_id',
    'ensureSubscription',
    {
      method: 'POST',
      body: JSON.stringify({ user_id: userId, tier: 'free', status: 'active' }),
    },
    { Prefer: 'return=representation,resolution=ignore-duplicates' },
  );
  const rows = (await res.json()) as SubscriptionRow[];
  const row = rows[0];
  if (row) return row;
  const refetched = await getSubscription(env, userId);
  if (!refetched) throw new Error('ensureSubscription could not create row');
  return refetched;
}

export type SubscriptionPatch = Partial<Omit<SubscriptionRow, 'user_id' | 'mirror_revision'>>;

async function patchSubscription(
  env: Env,
  userId: string,
  patch: SubscriptionPatch,
  identityFilter = '',
): Promise<SubscriptionRow | null> {
  const res = await createPostgrestClient(env).request(
    `subscriptions?user_id=eq.${encodeURIComponent(userId)}${identityFilter}`,
    'updateSubscription',
    {
      method: 'PATCH',
      body: JSON.stringify(patch),
    },
    { Prefer: 'return=representation' },
  );
  const rows = (await res.json()) as SubscriptionRow[];
  return rows[0] ?? null;
}

/** Patches a user's subscription row and returns the updated row. */
export async function updateSubscription(
  env: Env,
  userId: string,
  patch: SubscriptionPatch,
): Promise<SubscriptionRow> {
  const row = await patchSubscription(env, userId, patch);
  if (!row) throw new Error('updateSubscription returned no row');
  return row;
}

/** Patches only while the observed Stripe identity and any supplied revision still match. */
export function updateSubscriptionForStripeSubscription(
  env: Env,
  userId: string,
  expectedStripeSubscriptionId: string | null,
  patch: SubscriptionPatch,
  expectedAttemptId?: string | null,
  expectedRevision?: number,
): Promise<SubscriptionRow | null> {
  const expected =
    expectedStripeSubscriptionId === null
      ? 'is.null'
      : `eq.${encodeURIComponent(expectedStripeSubscriptionId)}`;
  let attempt = '';
  if (expectedAttemptId === null) {
    attempt = '&stripe_checkout_attempt=is.null';
  } else if (expectedAttemptId !== undefined) {
    attempt = `&${encodeURIComponent('stripe_checkout_attempt->>id')}=eq.${encodeURIComponent(expectedAttemptId)}`;
  }
  const revision = expectedRevision === undefined ? '' : `&mirror_revision=eq.${expectedRevision}`;
  return patchSubscription(
    env,
    userId,
    patch,
    `&stripe_subscription_id=${expected}${attempt}${revision}`,
  );
}

/** Applies settings only to the paid tier and period the caller reviewed. */
export function updatePaygForCurrentPeriod(
  env: Env,
  sub: SubscriptionRow,
  patch: SubscriptionPatch,
): Promise<SubscriptionRow | null> {
  return patchSubscription(
    env,
    sub.user_id,
    patch,
    `&stripe_subscription_id=eq.${encodeURIComponent(sub.stripe_subscription_id ?? '')}` +
      `&tier=eq.${sub.tier}&status=eq.active` +
      `&current_period_start=eq.${encodeURIComponent(sub.current_period_start)}` +
      `&payg_enabled=eq.${sub.payg_enabled}`,
  );
}
