import { describe, expect, it } from 'vitest';
import type { UsageSnapshot } from '@announceit/types';
import {
  allowanceRestrictsServing,
  canServeBillableContent,
  entitledPaygEnabled,
  entitledTier,
  evaluateServing,
  evaluateServingRestriction,
  type ServingEvaluationInputs,
  evaluateSpending,
  includedAllowanceExhausted,
  includedViews,
  overageViews,
  parsePaygCentsPerView,
  paygChargeCents,
  resolveUsagePeriodStartIso,
} from './index.js';

const snapshot = (accruedCents: number, viewsThisPeriod = 0): UsageSnapshot => ({
  accruedCents,
  viewsThisPeriod,
});

describe('usage calculations', () => {
  it('returns included views per tier', () => {
    expect(includedViews('free')).toBe(1_000);
    expect(includedViews('standard')).toBe(25_000);
    expect(includedViews('premium')).toBe(100_000);
  });

  it('computes overage beyond included allowance', () => {
    expect(overageViews('free', 999)).toBe(0);
    expect(overageViews('free', 1_500)).toBe(500);
  });

  it('computes PAYG charge in whole cents', () => {
    expect(paygChargeCents(2_500, 0.1)).toBe(250);
    expect(paygChargeCents(333, 0.1)).toBe(33);
  });

  it('treats malformed views as no overage', () => {
    expect(overageViews('free', Number.NaN)).toBe(0);
    expect(overageViews('free', -1)).toBe(0);
    expect(overageViews('free', Number.POSITIVE_INFINITY)).toBe(0);
    expect(overageViews('free', Number.NEGATIVE_INFINITY)).toBe(0);
  });

  it('treats malformed inputs as no PAYG charge', () => {
    expect(paygChargeCents(Number.NaN, 0.1)).toBe(0);
    expect(paygChargeCents(-5, 0.1)).toBe(0);
    expect(paygChargeCents(Number.POSITIVE_INFINITY, 0.1)).toBe(0);
    expect(paygChargeCents(100, Number.NaN)).toBe(0);
    expect(paygChargeCents(100, -0.1)).toBe(0);
    expect(paygChargeCents(100, Number.POSITIVE_INFINITY)).toBe(0);
  });
});

describe('included allowance serving restriction', () => {
  it('is exhausted exactly at the tier allowance, not before it', () => {
    expect(includedAllowanceExhausted('free', 999)).toBe(false);
    expect(includedAllowanceExhausted('free', 1_000)).toBe(true);
    expect(includedAllowanceExhausted('standard', 24_999)).toBe(false);
    expect(includedAllowanceExhausted('standard', 25_000)).toBe(true);
  });

  it('is never exhausted for malformed views', () => {
    expect(includedAllowanceExhausted('free', Number.NaN)).toBe(false);
    expect(includedAllowanceExhausted('free', -1)).toBe(false);
    expect(includedAllowanceExhausted('free', Number.POSITIVE_INFINITY)).toBe(false);
    expect(includedAllowanceExhausted('free', Number.NEGATIVE_INFINITY)).toBe(false);
  });

  it('restricts serving at exhaustion while PAYG is disabled for the account', () => {
    expect(allowanceRestrictsServing('standard', 24_999, false)).toBe(false);
    expect(allowanceRestrictsServing('standard', 25_000, false)).toBe(true);
    expect(allowanceRestrictsServing('standard', 25_001, false)).toBe(true);
  });

  it('keeps the PAYG seam small: enabled PAYG converts overage to billable usage', () => {
    expect(allowanceRestrictsServing('standard', 25_000, true)).toBe(false);
    expect(allowanceRestrictsServing('premium', 150_000, true)).toBe(false);
  });

  it('always restricts at exhaustion on Free because PAYG is unavailable', () => {
    expect(allowanceRestrictsServing('free', 1_000, false)).toBe(true);
    expect(allowanceRestrictsServing('free', 1_000, true)).toBe(true);
  });
});

describe('serving restriction composition', () => {
  const restriction = (overrides: Partial<Parameters<typeof evaluateServingRestriction>[0]> = {}) =>
    evaluateServingRestriction({
      tier: 'standard',
      viewsThisPeriod: 0,
      paygEnabled: false,
      spendingCapBlocked: false,
      ...overrides,
    });

  it('does not restrict below either boundary', () => {
    expect(restriction({ viewsThisPeriod: 24_999 }).billableUsageBlocked).toBe(false);
  });

  it('restricts at the allowance even when the money cap is not blocked', () => {
    const result = restriction({ viewsThisPeriod: 25_000 });
    expect(result.allowanceExhausted).toBe(true);
    expect(result.allowanceRestricted).toBe(true);
    expect(result.spendingCapBlocked).toBe(false);
    expect(result.billableUsageBlocked).toBe(true);
  });

  it('restricts at the money cap even below the allowance', () => {
    const result = restriction({ spendingCapBlocked: true });
    expect(result.allowanceRestricted).toBe(false);
    expect(result.spendingCapBlocked).toBe(true);
    expect(result.billableUsageBlocked).toBe(true);
  });

  it('composes both boundaries without letting PAYG hide a money-cap restriction', () => {
    const result = restriction({
      viewsThisPeriod: 25_000,
      paygEnabled: true,
      spendingCapBlocked: true,
    });
    expect(result.allowanceExhausted).toBe(true);
    expect(result.allowanceRestricted).toBe(false);
    expect(result.spendingCapBlocked).toBe(true);
    expect(result.billableUsageBlocked).toBe(true);
  });
});

describe('usage period resolution', () => {
  const now = new Date('2026-06-15T12:30:00.000Z');

  it('uses the mirrored Stripe period for an entitled paid subscription', () => {
    expect(
      resolveUsagePeriodStartIso(
        {
          effectiveTier: 'standard',
          currentPeriodStart: '2026-06-07T08:00:00.000Z',
        },
        now,
      ),
    ).toBe('2026-06-07T08:00:00.000Z');
  });

  it('uses the current UTC calendar month for free-effective accounts', () => {
    for (const inputs of [
      {
        effectiveTier: 'free' as const,
        currentPeriodStart: '2026-01-01T00:00:00.000Z',
      },
      {
        effectiveTier: 'standard' as const,
        currentPeriodStart: null,
      },
    ]) {
      expect(resolveUsagePeriodStartIso(inputs, now)).toBe('2026-06-01T00:00:00.000Z');
    }
  });
});

describe('spending cap evaluation', () => {
  it('is ok with no cap, but still flags threshold billing', () => {
    const e = evaluateSpending(snapshot(800), null, 600);
    expect(e.state).toBe('ok');
    expect(e.capFraction).toBeNull();
    expect(e.billableUsageBlocked).toBe(false);
    expect(e.thresholdBillingDue).toBe(true);
  });

  it('transitions through 80/90/100% warnings', () => {
    expect(evaluateSpending(snapshot(700), 1000, 0).state).toBe('ok');
    expect(evaluateSpending(snapshot(800), 1000, 0).state).toBe('warn_80');
    expect(evaluateSpending(snapshot(900), 1000, 0).state).toBe('warn_90');
    expect(evaluateSpending(snapshot(1000), 1000, 0).state).toBe('capped');
    expect(evaluateSpending(snapshot(1200), 1000, 0).state).toBe('capped');
  });

  it('blocks billable usage only when capped', () => {
    expect(canServeBillableContent(evaluateSpending(snapshot(900), 1000, 0))).toBe(true);
    expect(canServeBillableContent(evaluateSpending(snapshot(1000), 1000, 0))).toBe(false);
  });

  it('flags threshold billing at $5.00 of unbilled spend', () => {
    expect(evaluateSpending(snapshot(0), 1000, 499).thresholdBillingDue).toBe(false);
    expect(evaluateSpending(snapshot(0), 1000, 500).thresholdBillingDue).toBe(true);
  });
});

/* eslint-disable sonarjs/no-floating-point-equality -- exact parser outputs are intentional */
describe('parsePaygCentsPerView', () => {
  it('parses valid positive rates, including partial numeric prefixes', () => {
    expect(parsePaygCentsPerView('0.05')).toBe(0.05);
    expect(parsePaygCentsPerView('1')).toBe(1);
    expect(parsePaygCentsPerView('0.25abc')).toBe(0.25);
  });

  it('accepts zero as a valid rate', () => {
    expect(parsePaygCentsPerView('0')).toBe(0);
    expect(parsePaygCentsPerView('0.0')).toBe(0);
  });

  it('falls back to the 0.05 default for negative rates', () => {
    expect(parsePaygCentsPerView('-1')).toBe(0.05);
    expect(parsePaygCentsPerView('-0.001')).toBe(0.05);
  });

  it('falls back to the 0.05 default for NaN/non-numeric values', () => {
    expect(parsePaygCentsPerView('abc')).toBe(0.05);
    expect(parsePaygCentsPerView('NaN')).toBe(0.05);
    expect(parsePaygCentsPerView('Infinity')).toBe(0.05);
  });

  it('falls back to the 0.05 default for empty or undefined values', () => {
    expect(parsePaygCentsPerView('')).toBe(0.05);
    expect(parsePaygCentsPerView(undefined)).toBe(0.05);
    expect(parsePaygCentsPerView('   ')).toBe(0.05);
  });
});

/* eslint-enable sonarjs/no-floating-point-equality */

const inputs = (overrides: Partial<ServingEvaluationInputs> = {}): ServingEvaluationInputs => ({
  tier: 'standard',
  viewsThisPeriod: 0,
  paygEnabled: true,
  paygCentsPerView: 0.05,
  spendingCapCents: 5_000,
  ...overrides,
});

describe('evaluateServing (pure cap enforcement)', () => {
  it('serves when usage is below the cap', () => {
    // standard base = 1000c; well under a 5000c cap.
    const decision = evaluateServing(inputs({ viewsThisPeriod: 100_000 }));
    expect(decision.canServe).toBe(true);
    expect(decision.spending.billableUsageBlocked).toBe(false);
  });

  it('blocks billable serving once accrued spend reaches the cap', () => {
    // standard: 25k included. overage views billed at 0.05c each.
    // base 1000c. To hit a 5000c cap we need 4000c of PAYG => 80,000 overage views.
    const decision = evaluateServing({
      tier: 'standard',
      viewsThisPeriod: 25_000 + 80_000,
      paygEnabled: true,
      paygCentsPerView: 0.05,
      spendingCapCents: 5_000,
    });
    expect(decision.spending.state).toBe('capped');
    expect(decision.canServe).toBe(false);
  });

  it('restricts exactly at the included allowance when PAYG is disabled and no money cap exists', () => {
    const decision = evaluateServing({
      tier: 'standard',
      viewsThisPeriod: 25_000,
      paygEnabled: false,
      paygCentsPerView: 0.05,
      spendingCapCents: null,
    });
    expect(decision.spending.state).toBe('ok');
    expect(decision.spending.billableUsageBlocked).toBe(false);
    expect(decision.canServe).toBe(false);
  });

  it.each([
    { tier: 'standard' as const, allowance: 25_000, monthlyPriceCents: 1_000 },
    { tier: 'premium' as const, allowance: 100_000, monthlyPriceCents: 2_000 },
  ])(
    'keeps $tier flat at its allowance while PAYG is disabled',
    ({ tier, allowance, monthlyPriceCents }) => {
      const decision = evaluateServing({
        tier,
        viewsThisPeriod: allowance + 1_000,
        paygEnabled: false,
        paygCentsPerView: 0.05,
        spendingCapCents: null,
      });

      expect(decision.paygCents).toBe(0);
      expect(decision.accruedCents).toBe(monthlyPriceCents);
      expect(decision.canServe).toBe(false);
    },
  );

  it('serves below the included allowance when PAYG is disabled and no money cap exists', () => {
    const decision = evaluateServing({
      tier: 'standard',
      viewsThisPeriod: 24_999,
      paygEnabled: false,
      paygCentsPerView: 0.05,
      spendingCapCents: null,
    });
    expect(decision.canServe).toBe(true);
  });

  it('lets enabled PAYG serve beyond the allowance subject to the money cap', () => {
    const decision = evaluateServing({
      tier: 'standard',
      viewsThisPeriod: 25_000,
      paygEnabled: true,
      paygCentsPerView: 0.05,
      spendingCapCents: null,
    });
    expect(decision.canServe).toBe(true);
  });

  it('never treats malformed Free-tier PAYG state as chargeable overage', () => {
    const decision = evaluateServing({
      tier: 'free',
      viewsThisPeriod: 10_100,
      paygEnabled: true,
      paygCentsPerView: 0.05,
      spendingCapCents: 1,
    });
    expect(decision.spending.state).toBe('ok');
    expect(decision.canServe).toBe(false);
  });

  it('keeps the money cap independent below the included allowance', () => {
    const decision = evaluateServing({
      tier: 'standard',
      viewsThisPeriod: 0,
      paygEnabled: false,
      paygCentsPerView: 0.05,
      spendingCapCents: 900,
    });
    expect(decision.spending.state).toBe('capped');
    expect(decision.canServe).toBe(false);
  });

  it('composes allowance and money caps as independent restrictions', () => {
    const allowanceOnly = evaluateServing({
      tier: 'standard',
      viewsThisPeriod: 25_000,
      paygEnabled: false,
      paygCentsPerView: 0.05,
      spendingCapCents: 5_000,
    });
    expect(allowanceOnly.spending.state).not.toBe('capped');
    expect(allowanceOnly.canServe).toBe(false);

    const moneyOnly = evaluateServing({
      tier: 'standard',
      viewsThisPeriod: 0,
      paygEnabled: false,
      paygCentsPerView: 0.05,
      spendingCapCents: 900,
    });
    expect(moneyOnly.spending.state).toBe('capped');
    expect(moneyOnly.canServe).toBe(false);
  });
});

describe('entitledTier / entitledPaygEnabled (subscription-status enforcement)', () => {
  it('keeps the mirrored tier for active subscriptions', () => {
    expect(entitledTier('premium', 'active')).toBe('premium');
    expect(entitledTier('standard', 'active')).toBe('standard');
    expect(entitledTier('free', 'active')).toBe('free');
  });

  it('grants past_due subscriptions a grace period (dunning in flight)', () => {
    expect(entitledTier('premium', 'past_due')).toBe('premium');
    expect(entitledPaygEnabled(true, 'past_due')).toBe(true);
  });

  it('strips paid tier entitlements for canceled subscriptions', () => {
    expect(entitledTier('premium', 'canceled')).toBe('free');
    expect(entitledTier('standard', 'canceled')).toBe('free');
    expect(entitledPaygEnabled(true, 'canceled')).toBe(false);
  });

  it('strips paid tier entitlements for incomplete (never paid) subscriptions', () => {
    expect(entitledTier('premium', 'incomplete')).toBe('free');
    expect(entitledTier('standard', 'incomplete')).toBe('free');
    expect(entitledPaygEnabled(true, 'incomplete')).toBe(false);
  });

  it('fails open on a missing status (consistent with the guard philosophy)', () => {
    expect(entitledTier('standard', null)).toBe('standard');
    expect(entitledTier('standard', undefined)).toBe('standard');
    expect(entitledPaygEnabled(true, null)).toBe(true);
  });
});
