/**
 * Serving-restriction guard for the widget runtime (WP-15).
 *
 * Two independent boundaries can restrict billable serving: the tier's
 * included monthly view allowance (while PAYG is not active) and the
 * owner-set money spending cap. When either is reached, the runtime must stop
 * counting billable usage and serve the restricted state instead of content
 * (plans/features/billing.md, plans/features/billing-payg.md).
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
 * delivery; caps are enforced as protection, not as gates that can take a
 * widget offline on infra hiccups.
 */
import type {
  ServingRestrictionStatus,
  SpendingEvaluation,
  SubscriptionStatus,
  Tier,
} from '@announceit/types';
import {
  entitledPaygEnabled,
  entitledTier,
  evaluateServing,
  type ServingEvaluationInputs,
} from '@announceit/billing';
import type { Env } from './env.js';
import { paygCentsPerView } from './env.js';

// Keep the established runtime API stable while the shared implementation
// lives in the billing package.
export { entitledPaygEnabled, entitledTier } from '@announceit/billing';

/** Inputs needed to derive an account's spending state for a billing period. */
export type WidgetSpendingInputs = ServingEvaluationInputs;

/** Result of a spending decision: the evaluation plus a serve/skip verdict. */
export interface ServingDecision {
  readonly evaluation: SpendingEvaluation;
  /** Composite verdict for the allowance and owner-set money-cap boundaries. */
  readonly restriction: ServingRestrictionStatus;
  /** Whether the runtime may serve billable content (false ⇒ restricted state). */
  readonly canServe: boolean;
}

/**
 * Pure serving decision: delegates accrued-spend derivation and both boundary
 * verdicts to the billing core. This remains the runtime's stable testable seam.
 *
 * @param inputs - The account's tier, usage, PAYG state and cap.
 * @returns The money-cap evaluation, composite restriction, and serve verdict.
 */
export function decideServing(inputs: WidgetSpendingInputs): ServingDecision {
  const serving = evaluateServing(inputs);
  return {
    evaluation: serving.spending,
    restriction: serving.restriction,
    canServe: serving.canServe,
  };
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
  if (!widgetRes.ok) {
    // Diagnostic only: the status code, never the URL or headers (secrets).
    console.warn(
      `[billing-guard] widget owner lookup failed with status ${widgetRes.status}; failing open.`,
    );
    return null;
  }
  const widgetRows = (await widgetRes.json()) as Array<{ owner_id?: string }>;
  const ownerId = widgetRows[0]?.owner_id;
  if (!ownerId) return null;

  const subRes = await fetch(
    `${url}/rest/v1/subscriptions?user_id=eq.${encodeURIComponent(ownerId)}` +
      `&select=tier,status,payg_enabled,spending_cap_cents,current_period_start&limit=1`,
    { headers },
  );
  if (!subRes.ok) {
    console.warn(
      `[billing-guard] subscription lookup failed with status ${subRes.status}; failing open.`,
    );
    return null;
  }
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

/**
 * Sums views across the owner's widgets since the period start.
 *
 * Returns `null` (not zero) when usage data cannot be loaded: conflating a
 * failed lookup with "zero views" would silently evaluate caps against a
 * fabricated usage figure instead of failing open. Zero is reserved for
 * legitimate empty results — the owner genuinely has no widgets or no usage.
 */
async function fetchViewsThisPeriod(
  url: string,
  headers: Record<string, string>,
  ownerId: string,
  sinceIso: string,
): Promise<number | null> {
  const widgetsRes = await fetch(
    `${url}/rest/v1/widgets?owner_id=eq.${encodeURIComponent(ownerId)}&select=id`,
    { headers },
  );
  if (!widgetsRes.ok) {
    // Diagnostic only: the status code, never the URL or headers (secrets).
    console.warn(
      `[billing-guard] widgets usage lookup failed with status ${widgetsRes.status}; failing open.`,
    );
    return null;
  }
  const ids = ((await widgetsRes.json()) as Array<{ id: string }>).map((r) => r.id);
  if (ids.length === 0) return 0;

  const usageRes = await fetch(
    `${url}/rest/v1/usage_events?widget_id=in.(${ids.map(encodeURIComponent).join(',')})` +
      `&occurred_at=gte.${encodeURIComponent(sinceIso)}&select=view_count`,
    { headers },
  );
  if (!usageRes.ok) {
    console.warn(
      `[billing-guard] usage events lookup failed with status ${usageRes.status}; failing open.`,
    );
    return null;
  }
  const rows = (await usageRes.json()) as Array<{ view_count: number }>;
  return rows.reduce((acc, r) => acc + r.view_count, 0);
}

/**
 * Evaluates whether a widget may serve billable content given its owner's
 * included-view allowance and spending cap. Loads usage from Supabase and
 * delegates to {@link decideServing}.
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

    const viewsThisPeriod = await fetchViewsThisPeriod(
      url,
      headers,
      owner.ownerId,
      owner.periodStart,
    );
    // Fail open when usage data is unavailable: never evaluate caps against a
    // fabricated zero-usage figure.
    if (viewsThisPeriod === null) return null;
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
