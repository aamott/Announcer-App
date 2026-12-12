import { describe, expect, it } from 'vitest';
import { HARNESS_VOLUMES, generateUsageEvents, totalViews } from './harness.js';

describe('billing test harness', () => {
  it('generates the required volumes without real traffic', () => {
    for (const volume of HARNESS_VOLUMES) {
      const events = generateUsageEvents({ widgetId: 'w1', totalViews: volume });
      expect(totalViews(events)).toBe(volume);
    }
  });

  it('spreads views across buckets while preserving the total', () => {
    const events = generateUsageEvents({ widgetId: 'w1', totalViews: 1000, buckets: 7 });
    expect(events).toHaveLength(7);
    expect(totalViews(events)).toBe(1000);
  });

  it('marks generated usage as not yet reported to Stripe', () => {
    const events = generateUsageEvents({ widgetId: 'w1', totalViews: 10 });
    expect(events.every((e) => e.billingReported === false)).toBe(true);
  });

  it('validates inputs', () => {
    expect(() => generateUsageEvents({ widgetId: 'w1', totalViews: -1 })).toThrow(RangeError);
    expect(() => generateUsageEvents({ widgetId: 'w1', totalViews: 10, buckets: 0 })).toThrow(
      RangeError,
    );
  });
});
