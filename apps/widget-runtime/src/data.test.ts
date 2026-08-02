import { describe, expect, it } from 'vitest';
import { capAnnouncements } from './data.js';
import type { PublicAnnouncement } from '@announceit/types';

// Build N fake announcements for testing.
function makeAnnouncements(n: number): PublicAnnouncement[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `a${i}`,
    title: `Title ${i}`,
    content: `Body ${i}`,
    sortOrder: i,
  }));
}

describe('capAnnouncements', () => {
  it('returns all announcements when maxItems is null', () => {
    const items = makeAnnouncements(5);
    expect(capAnnouncements(items, null)).toEqual(items);
  });

  it('returns all announcements when maxItems is non-positive', () => {
    const items = makeAnnouncements(5);
    expect(capAnnouncements(items, 0)).toEqual(items);
    expect(capAnnouncements(items, -2)).toEqual(items);
  });

  it('returns all announcements when maxItems is non-finite', () => {
    const items = makeAnnouncements(5);
    expect(capAnnouncements(items, NaN)).toEqual(items);
    expect(capAnnouncements(items, Infinity)).toEqual(items);
  });

  it('caps to the first N items when maxItems is a positive integer', () => {
    const items = makeAnnouncements(10);
    expect(capAnnouncements(items, 3)).toEqual(items.slice(0, 3));
  });

  it('floors non-integer maxItems', () => {
    const items = makeAnnouncements(10);
    expect(capAnnouncements(items, 3.9)).toEqual(items.slice(0, 3));
  });

  it('returns all items when maxItems exceeds the length', () => {
    const items = makeAnnouncements(3);
    expect(capAnnouncements(items, 10)).toEqual(items);
  });

  it('returns a shallow copy when unbounded (does not alias input)', () => {
    const items = makeAnnouncements(3);
    const result = capAnnouncements(items, null);
    expect(result).toEqual(items);
    expect(result).not.toBe(items);
  });

  it('returns a copy when capped (slice already copies)', () => {
    const items = makeAnnouncements(5);
    const result = capAnnouncements(items, 2);
    expect(result).toEqual(items.slice(0, 2));
    expect(result).not.toBe(items);
  });

  it('returns all announcements when 0 < maxItems < 1 (floors to 0 = unbounded)', () => {
    const items = makeAnnouncements(5);
    expect(capAnnouncements(items, 0.5)).toEqual(items);
    expect(capAnnouncements(items, 0.9)).toEqual(items);
  });

  it('clamps very large maxItems to MAX_SAFE_INTEGER', () => {
    const items = makeAnnouncements(3);
    expect(capAnnouncements(items, 1e30)).toEqual(items);
    expect(capAnnouncements(items, Number.MAX_SAFE_INTEGER)).toEqual(items);
  });

  it('handles negative zero as unbounded', () => {
    const items = makeAnnouncements(5);
    expect(capAnnouncements(items, -0)).toEqual(items);
  });
});
