import { describe, expect, it } from 'vitest';
import type { UsageView } from '@announceit/api-client';
import {
  computeAnalyticsSummary,
  formatViews,
  startOfMonthUtc,
  type WidgetRef,
} from './metrics.js';

const NOW = new Date('2026-06-11T12:00:00Z');

const widgets: WidgetRef[] = [
  { id: 'w1', name: 'Product updates' },
  { id: 'w2', name: 'Release notes' },
];

function ev(widgetId: string, occurredAt: string, views: number): UsageView {
  return { widgetId, occurredAt, views };
}

describe('startOfMonthUtc', () => {
  it('returns the first instant of the current UTC month', () => {
    expect(startOfMonthUtc(NOW)).toBe('2026-06-01T00:00:00.000Z');
  });
});

describe('computeAnalyticsSummary', () => {
  it('reports no data for an empty event list', () => {
    const summary = computeAnalyticsSummary([], widgets, NOW);
    expect(summary.hasData).toBe(false);
    expect(summary.totalViews).toBe(0);
    expect(summary.monthlyViews).toBe(0);
    // Known widgets still appear with zero views.
    expect(summary.perWidget).toHaveLength(2);
    expect(summary.perWidget.every((w) => w.views === 0)).toBe(true);
  });

  it('sums total views across all events', () => {
    const events = [
      ev('w1', '2026-04-10T00:00:00Z', 10),
      ev('w1', '2026-06-02T00:00:00Z', 4),
      ev('w2', '2026-06-05T00:00:00Z', 6),
    ];
    const summary = computeAnalyticsSummary(events, widgets, NOW);
    expect(summary.totalViews).toBe(20);
    expect(summary.hasData).toBe(true);
  });

  it('counts only the current UTC month for monthly views', () => {
    const events = [
      // Previous month — excluded.
      ev('w1', '2026-05-31T23:59:59Z', 100),
      // This month — included.
      ev('w1', '2026-06-01T00:00:00Z', 3),
      ev('w2', '2026-06-10T08:00:00Z', 7),
    ];
    const summary = computeAnalyticsSummary(events, widgets, NOW);
    expect(summary.monthlyViews).toBe(10);
    expect(summary.totalViews).toBe(110);
  });

  it('aggregates per widget and sorts by views descending', () => {
    const events = [
      ev('w1', '2026-06-02T00:00:00Z', 2),
      ev('w2', '2026-06-03T00:00:00Z', 9),
      ev('w1', '2026-06-04T00:00:00Z', 1),
    ];
    const summary = computeAnalyticsSummary(events, widgets, NOW);
    expect(summary.perWidget.map((w) => [w.widgetName, w.views])).toEqual([
      ['Release notes', 9],
      ['Product updates', 3],
    ]);
  });

  it('breaks ties by widget name for a stable order', () => {
    const events = [ev('w1', '2026-06-02T00:00:00Z', 5), ev('w2', '2026-06-02T00:00:00Z', 5)];
    const summary = computeAnalyticsSummary(events, widgets, NOW);
    expect(summary.perWidget.map((w) => w.widgetName)).toEqual([
      'Product updates',
      'Release notes',
    ]);
  });

  it('scopes cleanly to a single widget (the Analytics tab case)', () => {
    const single: WidgetRef[] = [{ id: 'w1', name: 'Product updates' }];
    const events = [ev('w1', '2026-06-02T00:00:00Z', 8)];
    const summary = computeAnalyticsSummary(events, single, NOW);
    expect(summary.perWidget).toEqual([
      { widgetId: 'w1', widgetName: 'Product updates', views: 8 },
    ]);
    expect(summary.totalViews).toBe(8);
  });
});

describe('formatViews', () => {
  it('groups thousands for readability', () => {
    expect(formatViews(0)).toBe('0');
    expect(formatViews(1234)).toBe('1,234');
    expect(formatViews(1000000)).toBe('1,000,000');
  });
});
