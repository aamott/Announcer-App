/**
 * Focused unit tests for the pure per-widget usage aggregation seam used by
 * the widgets-list second-pass Views column.
 */
import { describe, expect, it } from 'vitest';
import type { UsageView } from '@announceit/api-client';
import { aggregateViewsByWidget } from './useWidgetViews.js';

function usageEvent(widgetId: string, views: number, occurredAt?: string): UsageView {
  return { widgetId, views, occurredAt: occurredAt ?? '2026-06-11T12:00:00Z' };
}

describe('aggregateViewsByWidget', () => {
  it('sums multiple usage events for one widget', () => {
    const totals = aggregateViewsByWidget([
      usageEvent('w1', 3, '2026-06-01T08:00:00Z'),
      usageEvent('w1', 7, '2026-06-02T08:00:00Z'),
      usageEvent('w1', 2, '2026-06-03T08:00:00Z'),
    ]);

    expect(totals.get('w1')).toBe(12);
    expect(totals.size).toBe(1);
  });

  it('keeps totals separate across multiple widgets', () => {
    const totals = aggregateViewsByWidget([
      usageEvent('w1', 3),
      usageEvent('w2', 8),
      usageEvent('w1', 4),
      usageEvent('w3', 1),
      usageEvent('w2', 2),
    ]);

    expect(Object.fromEntries(totals)).toEqual({ w1: 7, w2: 10, w3: 1 });
  });
});
