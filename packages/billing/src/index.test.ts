import { describe, expect, it } from 'vitest';
import type { UsageSnapshot } from '@announceit/types';
import {
  canServeBillableContent,
  evaluateSpending,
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
