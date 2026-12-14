/**
 * Best-effort serving restriction for the owner's allowance and money cap.
 * The shared evaluator owns the decisions. The runtime serves content if the
 * subscription lookup or usage total is unavailable.
 */
import {
  entitledTier,
  evaluateServing,
  isPaygActivated,
  resolveUsagePeriodStartIso,
  type ServingEvaluation,
} from '@announceit/billing';
import { getOwnerBillingUsage } from '@announceit/billing/usage';
import { paygCentsPerView } from '@announceit/types';
import type { Env } from './env.js';
import { fetchOwnerSubscription, type OwnerSubscription } from './supabase.js';

/** An omitted subscription means the widget was loaded without the relationship. */
export async function evaluateWidgetSpending(
  env: Env,
  ownerId: string,
  subscription?: OwnerSubscription | null,
  websiteApproved = false,
): Promise<(ServingEvaluation & { paygCycleId?: string }) | null> {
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
    const paygActivated = isPaygActivated(env.PAYG_ACTIVATED);
    const usage = await getOwnerBillingUsage(
      url,
      serviceRoleKey,
      ownerId,
      periodStart,
      sub?.payg_consented_at && sub.stripe_subscription_id,
    );
    const paygEnabled = paygActivated && usage.acceptingViews && websiteApproved;
    const serving = evaluateServing({
      tier,
      viewsThisPeriod: usage.views,
      paygEnabled,
      paygCentsPerView: paygCentsPerView(tier),
      meteredPaygCents: usage.cents,
      spendingCapCents: sub?.spending_cap_cents ?? null,
    });
    if (
      serving.canServe &&
      paygEnabled &&
      serving.restriction.allowanceExhausted &&
      usage.cycleId
    ) {
      return { ...serving, paygCycleId: usage.cycleId };
    }
    return serving;
  } catch {
    // The serving boundary logs the fail-open outcome and elapsed time.
    return null;
  }
}
