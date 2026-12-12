/**
 * Best-effort serving restriction for the owner's allowance and money cap.
 * The shared evaluator owns the decisions. The runtime serves content if the
 * subscription lookup or usage total is unavailable.
 */
import {
  entitledPaygEnabled,
  entitledTier,
  evaluateServing,
  isPaygActivated,
  resolveUsagePeriodStartIso,
  type ServingEvaluation,
} from '@announceit/billing';
import { sumOwnerWidgetViewsSince } from '@announceit/billing/usage';
import { paygCentsPerView, type Env } from './env.js';
import { fetchOwnerSubscription } from './supabase.js';

/** Uses the owner read with the served widget so the widget needs only one read. */
export async function evaluateWidgetSpending(
  env: Env,
  ownerId: string,
): Promise<ServingEvaluation | null> {
  const { SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: serviceRoleKey } = env;
  if (!url || !serviceRoleKey) return null;

  try {
    const sub = await fetchOwnerSubscription(env, ownerId);
    const tier = entitledTier(sub?.tier ?? 'free', sub?.status);
    const periodStart = resolveUsagePeriodStartIso({
      effectiveTier: tier,
      currentPeriodStart: sub?.current_period_start,
    });
    const viewsThisPeriod = await sumOwnerWidgetViewsSince(
      url,
      serviceRoleKey,
      ownerId,
      periodStart,
    );
    return evaluateServing({
      tier,
      viewsThisPeriod,
      paygEnabled:
        isPaygActivated(env.PAYG_ACTIVATED) &&
        entitledPaygEnabled(sub?.payg_enabled ?? false, sub?.status),
      paygCentsPerView: paygCentsPerView(env),
      spendingCapCents: sub?.spending_cap_cents ?? null,
    });
  } catch {
    // Avoid logging connection details or credentials from upstream errors.
    console.warn('[billing-guard] billing lookup failed; failing open.');
    return null;
  }
}
