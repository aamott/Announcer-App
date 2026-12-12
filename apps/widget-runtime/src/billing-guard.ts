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
import { fetchOwnerSubscription, type OwnerSubscription } from './supabase.js';

/** An omitted subscription means the widget was loaded without the relationship. */
export async function evaluateWidgetSpending(
  env: Env,
  ownerId: string,
  subscription?: OwnerSubscription | null,
): Promise<ServingEvaluation | null> {
  const { SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: serviceRoleKey } = env;
  if (!url || !serviceRoleKey) return null;

  try {
    const sub =
      subscription === undefined ? await fetchOwnerSubscription(env, ownerId) : subscription;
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
    // The serving boundary logs the fail-open outcome and elapsed time.
    return null;
  }
}
