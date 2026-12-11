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

type SubscriptionPatch = Partial<Omit<SubscriptionRow, 'user_id'>>;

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

/** Patches only while the row still tracks the subscription observed by the caller. */
export function updateSubscriptionForStripeSubscription(
  env: Env,
  userId: string,
  expectedStripeSubscriptionId: string | null,
  patch: SubscriptionPatch,
): Promise<SubscriptionRow | null> {
  const expected =
    expectedStripeSubscriptionId === null
      ? 'is.null'
      : `eq.${encodeURIComponent(expectedStripeSubscriptionId)}`;
  return patchSubscription(env, userId, patch, `&stripe_subscription_id=${expected}`);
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
 * Page size for usage-events pagination. Matches the PostgREST `max_rows`
 * cap (`supabase/config.jsonc`); PostgREST never returns more rows than the
 * requested limit, so a page shorter than this is guaranteed to be the last.
 */
const USAGE_PAGE_SIZE = 1000;

/**
 * Defensive bound on pagination: 2,000 pages × 1,000 rows covers 2M rows —
 * double the largest monthly included allowance (premium, 1M views at one
 * row per view). A server still returning full pages past this point is
 * misbehaving, so the lookup fails loudly rather than looping forever or
 * reporting a partial total as complete.
 */
const USAGE_MAX_PAGES = 2_000;

/**
 * Sums recorded views across the given widgets since a timestamp. This is the
 * informational usage figure used for spending-state display; Stripe remains the
 * billing source of truth.
 *
 * Pages through `usage_events` with `limit`/`offset` and a stable `id`
 * ordering: PostgREST truncates every response at its `max_rows` cap (1,000
 * rows), so a single unpaginated query would silently undercount any period
 * with more views. Throws when the server returns a malformed page or never
 * yields a short page, consistent with the store's fail-loud contract —
 * callers must not treat a partially summed figure as authoritative.
 */
export async function sumViewsSince(
  env: Env,
  widgetIds: readonly string[],
  sinceIso: string,
): Promise<number> {
  if (widgetIds.length === 0) return 0;
  const inList = `(${widgetIds.map(encodeURIComponent).join(',')})`;
  const client = createPostgrestClient(env);
  const baseQuery =
    `usage_events?widget_id=in.${inList}` +
    `&occurred_at=gte.${encodeURIComponent(sinceIso)}&select=view_count&order=id.asc`;

  let total = 0;
  for (let page = 0; page < USAGE_MAX_PAGES; page += 1) {
    const rows = await client.getRows<{ view_count: number }>(
      `${baseQuery}&limit=${USAGE_PAGE_SIZE}&offset=${page * USAGE_PAGE_SIZE}`,
      'sumViewsSince',
    );
    if (!Array.isArray(rows)) {
      throw new Error('sumViewsSince received a malformed (non-array) page');
    }
    for (const row of rows) {
      if (typeof row?.view_count !== 'number' || !Number.isFinite(row.view_count)) {
        throw new Error('sumViewsSince received a row with a malformed view_count');
      }
      total += row.view_count;
    }
    // A short page is the end of the result set; a full one may continue.
    if (rows.length < USAGE_PAGE_SIZE) return total;
  }
  throw new Error('sumViewsSince exceeded its pagination bound');
}
