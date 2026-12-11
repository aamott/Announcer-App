import { describe, expect, it } from 'vitest';
import { formatShortDateUtc, formatUsdCents } from './format.js';

describe('formatUsdCents', () => {
  it('formats small positive amounts with two fraction digits', () => {
    expect(formatUsdCents(900)).toBe('$9.00');
    expect(formatUsdCents(1020)).toBe('$10.20');
    expect(formatUsdCents(0)).toBe('$0.00');
  });

  it('groups thousands and places the sign before the currency symbol', () => {
    expect(formatUsdCents(120000)).toBe('$1,200.00');
    expect(formatUsdCents(-500)).toBe('-$5.00');
  });
});

describe('formatShortDateUtc', () => {
  it('renders the UTC date regardless of the local time zone', () => {
    // 11pm UTC on Dec 31 is already Jan 1 in positive-offset zones; UTC keeps the day.
    expect(formatShortDateUtc('2026-12-31T23:00:00Z')).toBe('Dec 31');
  });
});
