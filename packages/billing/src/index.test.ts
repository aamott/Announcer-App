import { describe, expect, it } from 'vitest';
import type { UsageSnapshot } from '@announceit/types';
import {
  allowanceRestrictsServing,
  canServeBillableContent,
  evaluateServingRestriction,
  evaluateSpending,
  includedAllowanceExhausted,
  includedViews,
  overageViews,
  paygChargeCents,
} from './index.js';

const snapshot = (accruedCents: number, viewsThisPeriod = 0): UsageSnapshot => ({
  accruedCents,
  viewsThisPeriod,
});

describe('usage calculations', () => {
  it('returns included views per tier', () => {
    expect(includedViews('free')).toBe(10_000);
    expect(includedViews('standard')).toBe(100_000);
    expect(includedViews('premium')).toBe(1_000_000);
  });

  it('computes overage beyond included allowance', () => {
    expect(overageViews('free', 9_000)).toBe(0);
    expect(overageViews('free', 12_500)).toBe(2_500);
  });

  it('computes PAYG charge in whole cents', () => {
    expect(paygChargeCents(2_500, 0.1)).toBe(250);
    expect(paygChargeCents(333, 0.1)).toBe(33);
  });
});

describe('included allowance serving restriction', () => {
  it('is exhausted exactly at the tier allowance, not before it', () => {
    expect(includedAllowanceExhausted('free', 9_999)).toBe(false);
    expect(includedAllowanceExhausted('free', 10_000)).toBe(true);
    expect(includedAllowanceExhausted('standard', 99_999)).toBe(false);
    expect(includedAllowanceExhausted('standard', 100_000)).toBe(true);
  });

  it('restricts serving at exhaustion while PAYG is disabled for the account', () => {
    expect(allowanceRestrictsServing('standard', 99_999, false)).toBe(false);
    expect(allowanceRestrictsServing('standard', 100_000, false)).toBe(true);
    expect(allowanceRestrictsServing('standard', 100_001, false)).toBe(true);
  });

  it('keeps the PAYG seam small: enabled PAYG converts overage to billable usage', () => {
    expect(allowanceRestrictsServing('standard', 100_000, true)).toBe(false);
    expect(allowanceRestrictsServing('premium', 1_500_000, true)).toBe(false);
  });

  it('always restricts at exhaustion on Free because PAYG is unavailable', () => {
    expect(allowanceRestrictsServing('free', 10_000, false)).toBe(true);
    expect(allowanceRestrictsServing('free', 10_000, true)).toBe(true);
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
    expect(restriction({ viewsThisPeriod: 99_999 }).billableUsageBlocked).toBe(false);
  });

  it('restricts at the allowance even when the money cap is not blocked', () => {
    const result = restriction({ viewsThisPeriod: 100_000 });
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
      viewsThisPeriod: 100_000,
      paygEnabled: true,
      spendingCapBlocked: true,
    });
    expect(result.allowanceExhausted).toBe(true);
    expect(result.allowanceRestricted).toBe(false);
    expect(result.spendingCapBlocked).toBe(true);
    expect(result.billableUsageBlocked).toBe(true);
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
