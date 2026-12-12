import { describe, expect, it } from 'vitest';
import { DEFAULT_TIER_PRICE_CENTS, TIER_LIMITS, TIERS, THRESHOLD_BILLING_CENTS } from './tiers.js';

describe('tier limits', () => {
  it('defines limits for every tier', () => {
    for (const tier of TIERS) {
      expect(TIER_LIMITS[tier]).toBeDefined();
    }
  });

  it('matches the Phase 1 billing doc', () => {
    expect(TIER_LIMITS.free.maxWidgets).toBe(1);
    expect(TIER_LIMITS.free.maxCollaborators).toBe(1);
    expect(TIER_LIMITS.free.paygAvailable).toBe(false);
    expect(TIER_LIMITS.free.includedMonthlyViews).toBe(1_000);

    expect(TIER_LIMITS.standard.maxWidgets).toBe(5);
    expect(TIER_LIMITS.standard.maxCollaborators).toBe(5);
    expect(TIER_LIMITS.standard.paygAvailable).toBe(true);
    expect(TIER_LIMITS.standard.includedMonthlyViews).toBe(25_000);

    expect(TIER_LIMITS.premium.maxWidgets).toBe(10);
    expect(TIER_LIMITS.premium.maxCollaborators).toBeNull();
    expect(TIER_LIMITS.premium.paygAvailable).toBe(true);
    expect(TIER_LIMITS.premium.includedMonthlyViews).toBe(100_000);

    expect(DEFAULT_TIER_PRICE_CENTS).toEqual({ standard: 1000, premium: 2000 });
  });

  it('uses $5.00 threshold expressed in cents', () => {
    expect(THRESHOLD_BILLING_CENTS).toBe(500);
  });
});
