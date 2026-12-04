/**
 * Spending-cap guard for the widget runtime (WP-15).
 *
 * The spending cap is the PRIMARY billing protection (10_SECURITY_AND_FRAUD.MD →
 * "Billing Protection"). When an account reaches its cap, the runtime must stop
 * counting billable usage and serve the restricted state instead of content
 * (plans/features/billing-payg.md).
 *
 * This module REUSES the pure billing core (`@announceit/billing`) for every
 * decision — it never reimplements cap/threshold logic. It only composes the
 * account's usage snapshot from Supabase and delegates the verdict. It is
 * intentionally self-contained (its own minimal REST reads) so the worker's
 * serving path stays small and the lead can wire it with one call.
 *
 * Failure mode: this guard FAILS OPEN. If billing data cannot be loaded (no
 * Supabase config, network error, missing rows) it returns `null` and the caller
 * serves content as before. A security guard must never hard-crash widget
 * delivery; the cap is enforced as a protection, not a gate that can take a
 * widget offline on infra hiccups.
 */
import type { SpendingEvaluation, SubscriptionStatus, Tier } from '@announceit/types';
import { DEFAULT_TIER_PRICE_CENTS } from '@announceit/types';
import {
  canServeBillableContent,
  evaluateSpending,
  overageViews,
  paygChargeCents,
} from '@announceit/billing';
import type { Env } from './env.js';
import { paygCentsPerView } from './env.js';

/** Inputs needed to derive an account's spending state for a billing period. */
export interface WidgetSpendingInputs {
  readonly tier: Tier;
  /** Views recorded across the owner's widgets this billing period. */
  readonly viewsThisPeriod: number;
  /** Whether PAYG is enabled (overage only bills when enabled). */
  readonly paygEnabled: boolean;
  /** PAYG rate in cents per view. */
  readonly paygCentsPerView: number;
  /** User-defined spending cap in cents, or `null` when unset. */
  readonly spendingCapCents: number | null;
}

/** Result of a spending decision: the evaluation plus a serve/skip verdict. */
export interface ServingDecision {
  readonly evaluation: SpendingEvaluation;
  /** Whether the runtime may serve billable content (false ⇒ restricted state). */
  readonly canServe: boolean;
}

/** Subscription base cost for a tier (free = 0). Mirrors the API worker. */
function baseCentsForTier(tier: Tier): number {
  if (tier === 'standard') return DEFAULT_TIER_PRICE_CENTS.standard;
  if (tier === 'premium') return DEFAULT_TIER_PRICE_CENTS.premium;
  return 0;
}

/**
 * Subscription statuses that carry tier entitlements at serve time.
 *
 * - `active` covers Stripe `active`/`trialing` (the mirror normalizes both).
 * - `past_due` is granted a grace period: payment previously succeeded and
 *   Stripe dunning is still in flight — cutting widgets on a transient card
 *   failure would be a product regression, and the exposure is bounded because
 *   Stripe eventually cancels dead subscriptions (mirrored down to free by the
 *   webhook). No grace-period spec exists in plans/features/billing*.md, so
 *   this treats the whole dunning window as grace.
 * - `canceled` and `incomplete` (never paid) are NOT entitled.
 */
export const ENTITLED_STATUSES: ReadonlySet<SubscriptionStatus> = new Set(['active', 'past_due']);

/**
 * Defense-in-depth entitlement check: the effective tier for serving decisions.
 *
 * The API worker and Stripe webhook already avoid mirroring paid tiers for
 * unpaid subscriptions and mirror canceled ones down to free — but the mirror
 * can be stale (missed/delayed webhook, out-of-order events). A mirrored paid
 * tier whose subscription is `canceled` or `incomplete` must not grant paid
 * allowances at the edge, so the runtime re-checks `status` on every read and
 * falls back to `free` for non-entitled states.
 *
 * @param tier - The tier mirrored on the subscription row.
 * @param status - The subscription status mirrored on the same row.
 * @returns The tier to use for cap/allowance math.
 */
export function entitledTier(tier: Tier, status: SubscriptionStatus | null | undefined): Tier {
  if (status === null || status === undefined) return tier;
  return ENTITLED_STATUSES.has(status) ? tier : 'free';
}

/**
 * PAYG is only honored for entitled subscriptions. A non-entitled subscription
 * must not accrue overage charges (nor consume overage allowance math) — its
 * widgets are limited to the free tier's included usage.
 */
export function entitledPaygEnabled(
  paygEnabled: boolean,
  status: SubscriptionStatus | null | undefined,
): boolean {
  if (status === null || status === undefined) return paygEnabled;
  return ENTITLED_STATUSES.has(status) ? paygEnabled : false;
}

/**
 * Pure spending decision: composes accrued spend from usage and delegates the
 * verdict to the billing core. This is the testable heart of cap enforcement.
 *
 * @param inputs - The account's tier, usage, PAYG state and cap.
 * @returns The spending {@link SpendingEvaluation} and whether content may serve.
 */
export function decideServing(inputs: WidgetSpendingInputs): ServingDecision {
  const overage = overageViews(inputs.tier, inputs.viewsThisPeriod);
  const paygCents = inputs.paygEnabled ? paygChargeCents(overage, inputs.paygCentsPerView) : 0;
  const accruedCents = baseCentsForTier(inputs.tier) + paygCents;

  const evaluation = evaluateSpending(
    { viewsThisPeriod: inputs.viewsThisPeriod, accruedCents },
    inputs.spendingCapCents,
    paygCents,
  );

  return { evaluation, canServe: canServeBillableContent(evaluation) };
}

interface OwnerBilling {
  readonly ownerId: string;
  readonly tier: Tier;
  readonly status: SubscriptionStatus | null;
  readonly paygEnabled: boolean;
  readonly spendingCapCents: number | null;
  readonly periodStart: string;
}

function authHeaders(serviceKey: string): Record<string, string> {
  return {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
  };
}

/** Loads the widget owner's billing context (owner id, tier, cap, period). */
async function fetchOwnerBilling(
  url: string,
  headers: Record<string, string>,
  widgetId: string,
): Promise<OwnerBilling | null> {
  const widgetRes = await fetch(
    `${url}/rest/v1/widgets?id=eq.${encodeURIComponent(widgetId)}&select=owner_id&limit=1`,
    { headers },
  );
  if (!widgetRes.ok) return null;
  const widgetRows = (await widgetRes.json()) as Array<{ owner_id?: string }>;
  const ownerId = widgetRows[0]?.owner_id;
  if (!ownerId) return null;

  const subRes = await fetch(
    `${url}/rest/v1/subscriptions?user_id=eq.${encodeURIComponent(ownerId)}` +
      `&select=tier,status,payg_enabled,spending_cap_cents,current_period_start&limit=1`,
    { headers },
  );
  if (!subRes.ok) return null;
  const subRows = (await subRes.json()) as Array<{
    tier?: Tier;
    status?: SubscriptionStatus;
    payg_enabled?: boolean;
    spending_cap_cents?: number | null;
    current_period_start?: string;
  }>;
  const sub = subRows[0];

  return {
    ownerId,
    tier: sub?.tier ?? 'free',
    status: sub?.status ?? null,
    paygEnabled: sub?.payg_enabled ?? false,
    spendingCapCents: sub?.spending_cap_cents ?? null,
    periodStart: sub?.current_period_start ?? new Date(0).toISOString(),
  };
}

/** Sums views across the owner's widgets since the period start. */
async function fetchViewsThisPeriod(
  url: string,
  headers: Record<string, string>,
  ownerId: string,
  sinceIso: string,
): Promise<number> {
  const widgetsRes = await fetch(
    `${url}/rest/v1/widgets?owner_id=eq.${encodeURIComponent(ownerId)}&select=id`,
    { headers },
  );
  if (!widgetsRes.ok) return 0;
  const ids = ((await widgetsRes.json()) as Array<{ id: string }>).map((r) => r.id);
  if (ids.length === 0) return 0;

  const usageRes = await fetch(
    `${url}/rest/v1/usage_events?widget_id=in.(${ids.join(',')})` +
      `&occurred_at=gte.${encodeURIComponent(sinceIso)}&select=view_count`,
    { headers },
  );
  if (!usageRes.ok) return 0;
  const rows = (await usageRes.json()) as Array<{ view_count: number }>;
  return rows.reduce((acc, r) => acc + r.view_count, 0);
}

/**
 * Evaluates whether a widget may serve billable content given its owner's
 * spending cap. Loads usage from Supabase and delegates to {@link decideServing}.
 *
 * @param env - Worker environment (Supabase service-role creds).
 * @param widgetId - The widget being served.
 * @returns A {@link ServingDecision}, or `null` when billing data is unavailable
 *   (the caller should fail open and serve content).
 */
export async function evaluateWidgetSpending(
  env: Env,
  widgetId: string,
): Promise<ServingDecision | null> {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) return null;
  const url = env.SUPABASE_URL;
  const headers = authHeaders(env.SUPABASE_SERVICE_ROLE_KEY);

  try {
    const owner = await fetchOwnerBilling(url, headers, widgetId);
    if (!owner) return null;
    // No cap configured ⇒ nothing to enforce; let the caller serve normally.
    if (owner.spendingCapCents === null || owner.spendingCapCents <= 0) return null;

    const viewsThisPeriod = await fetchViewsThisPeriod(
      url,
      headers,
      owner.ownerId,
      owner.periodStart,
    );
    return decideServing({
      // Enforce entitlement at serve time: a canceled/incomplete subscription
      // keeps no paid-tier allowance even if the mirror still carries one.
      tier: entitledTier(owner.tier, owner.status),
      viewsThisPeriod,
      paygEnabled: entitledPaygEnabled(owner.paygEnabled, owner.status),
      paygCentsPerView: paygCentsPerView(env),
      spendingCapCents: owner.spendingCapCents,
    });
  } catch {
    // Fail open: never take a widget offline because billing lookup failed.
    return null;
  }
}
