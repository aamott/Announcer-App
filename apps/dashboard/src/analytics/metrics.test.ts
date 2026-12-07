import { describe, expect, it } from 'vitest';
import type { UsageView } from '@announceit/api-client';
import {
  binDaily,
  computeRangeReport,
  formatDayLabel,
  formatViews,
  parseAnalyticsRange,
  rangeLabel,
  startOfMonthUtc,
  type WidgetRef,
} from './metrics.js';

// Fixed reference instant: Thursday 2026-06-11T12:00:00Z.
const NOW = new Date('2026-06-11T12:00:00Z');

const widgets: WidgetRef[] = [
  { id: 'w1', name: 'Product updates' },
  { id: 'w2', name: 'Release notes' },
];

function ev(widgetId: string, occurredAt: string, views: number): UsageView {
  return { widgetId, occurredAt, views };
}

describe('parseAnalyticsRange', () => {
  it('accepts each fixed range value', () => {
    expect(parseAnalyticsRange('7d')).toBe('7d');
    expect(parseAnalyticsRange('30d')).toBe('30d');
    expect(parseAnalyticsRange('month')).toBe('month');
    expect(parseAnalyticsRange('all')).toBe('all');
  });

  it('falls back to 30d for missing or unknown values', () => {
    expect(parseAnalyticsRange(null)).toBe('30d');
    expect(parseAnalyticsRange('')).toBe('30d');
    expect(parseAnalyticsRange('custom')).toBe('30d');
  });
});

describe('rangeLabel', () => {
  it('describes each range honestly', () => {
    expect(rangeLabel('7d')).toBe('last 7 days');
    expect(rangeLabel('30d')).toBe('last 30 days');
    expect(rangeLabel('month')).toBe('month to date');
    expect(rangeLabel('all')).toBe('all time');
  });
});

describe('startOfMonthUtc', () => {
  it('returns the first instant of the current UTC month', () => {
    expect(startOfMonthUtc(NOW)).toBe('2026-06-01T00:00:00.000Z');
  });
});

describe('computeRangeReport', () => {
  it('spans exactly 30 UTC days including today for the 30d range', () => {
    const report = computeRangeReport([], widgets, NOW, '30d');
    expect(report.dayCount).toBe(30);
    expect(report.firstDayKey).toBe('2026-05-13');
    expect(report.lastDayKey).toBe('2026-06-11');
    // Every day is present, including zero-view days.
    expect(report.daily).toHaveLength(30);
    expect(report.daily.every((day) => day.views === 0)).toBe(true);
  });

  it('spans exactly 7 UTC days including today for the 7d range', () => {
    const report = computeRangeReport([], widgets, NOW, '7d');
    expect(report.dayCount).toBe(7);
    expect(report.firstDayKey).toBe('2026-06-05');
    expect(report.lastDayKey).toBe('2026-06-11');
  });

  it('spans the UTC calendar month to date for the month range', () => {
    const report = computeRangeReport([], widgets, NOW, 'month');
    expect(report.firstDayKey).toBe('2026-06-01');
    expect(report.lastDayKey).toBe('2026-06-11');
    expect(report.dayCount).toBe(11);
  });

  it('spans from the first event day through today for the all range', () => {
    const events = [ev('w1', '2026-03-02T10:00:00Z', 5), ev('w1', '2026-06-01T10:00:00Z', 5)];
    const report = computeRangeReport(events, widgets, NOW, 'all');
    expect(report.firstDayKey).toBe('2026-03-02');
    expect(report.lastDayKey).toBe('2026-06-11');
  });

  it('collapses the all range to today when there are no events', () => {
    const report = computeRangeReport([], widgets, NOW, 'all');
    expect(report.dayCount).toBe(1);
    expect(report.hasAnyData).toBe(false);
  });

  it('counts only in-range views for the range total but everything for all time', () => {
    const events = [
      // Before the 7d window.
      ev('w1', '2026-05-01T00:00:00Z', 100),
      // Inside the 7d window.
      ev('w1', '2026-06-06T08:00:00Z', 3),
      ev('w2', '2026-06-10T08:00:00Z', 7),
    ];
    const report = computeRangeReport(events, widgets, NOW, '7d');
    expect(report.totalViews).toBe(10);
    expect(report.allTimeViews).toBe(110);
    expect(report.hasAnyData).toBe(true);
  });

  it('keeps exact daily totals, including zero-view days', () => {
    const events = [ev('w1', '2026-06-06T08:00:00Z', 3), ev('w2', '2026-06-06T09:00:00Z', 4)];
    const report = computeRangeReport(events, widgets, NOW, '7d');
    const byKey = new Map(report.daily.map((day) => [day.key, day.views]));
    expect(byKey.get('2026-06-06')).toBe(7);
    expect(byKey.get('2026-06-07')).toBe(0);
    expect(report.daily).toHaveLength(7);
  });

  it('identifies the peak day only when a day actually has views', () => {
    const events = [ev('w1', '2026-06-06T08:00:00Z', 3), ev('w1', '2026-06-09T08:00:00Z', 9)];
    const report = computeRangeReport(events, widgets, NOW, '7d');
    expect(report.peakDay).toEqual({ key: '2026-06-09', views: 9 });

    const empty = computeRangeReport([], widgets, NOW, '7d');
    expect(empty.peakDay).toBeNull();
  });

  it('rounds the per-day average to a whole number', () => {
    const events = [ev('w1', '2026-06-06T08:00:00Z', 10)];
    const report = computeRangeReport(events, widgets, NOW, '7d');
    // 10 views over 7 days = 1.43 → 1.
    expect(report.averagePerDay).toBe(1);
  });

  it('builds per-widget rows with range views, all-time views, and share', () => {
    const events = [
      ev('w1', '2026-05-01T00:00:00Z', 100), // all-time only for w1 in 7d
      ev('w1', '2026-06-06T08:00:00Z', 6),
      ev('w2', '2026-06-07T08:00:00Z', 4),
    ];
    const report = computeRangeReport(events, widgets, NOW, '7d');
    const w1 = report.perWidget.find((row) => row.widgetId === 'w1');
    const w2 = report.perWidget.find((row) => row.widgetId === 'w2');
    expect(w1).toMatchObject({ rangeViews: 6, allTimeViews: 106 });
    expect(w2).toMatchObject({ rangeViews: 4, allTimeViews: 4 });
    expect(w1?.share).toBeCloseTo(0.6);
    expect(w2?.share).toBeCloseTo(0.4);
  });

  it('keeps zero-view widgets as accurate zero rows', () => {
    const events = [ev('w1', '2026-06-06T08:00:00Z', 5)];
    const report = computeRangeReport(events, widgets, NOW, '7d');
    const w2 = report.perWidget.find((row) => row.widgetId === 'w2');
    expect(w2).toMatchObject({ rangeViews: 0, allTimeViews: 0, share: 0 });
  });

  it('sorts per-widget rows by range views descending, ties by name', () => {
    const events = [ev('w1', '2026-06-06T08:00:00Z', 5), ev('w2', '2026-06-06T08:00:00Z', 5)];
    const report = computeRangeReport(events, widgets, NOW, '7d');
    expect(report.perWidget.map((row) => row.widgetName)).toEqual([
      'Product updates',
      'Release notes',
    ]);
  });
});

describe('binDaily', () => {
  it('returns daily bins when the budget covers every day', () => {
    const report = computeRangeReport([], widgets, NOW, '7d');
    const bins = binDaily(report.daily, 30);
    expect(bins).toHaveLength(7);
    expect(bins.every((bin) => bin.dayCount === 1)).toBe(true);
  });

  it('groups whole days exactly when the budget is smaller than the span', () => {
    const events = [ev('w1', '2026-06-06T08:00:00Z', 7), ev('w1', '2026-06-07T08:00:00Z', 3)];
    const report = computeRangeReport(events, widgets, NOW, '30d');
    const bins = binDaily(report.daily, 10);
    // 30 days / 10 bars → 3-day bins.
    expect(bins).toHaveLength(10);
    expect(bins.every((bin) => bin.dayCount === 3)).toBe(true);
    // The sum across bins is exactly the range total — no invented precision.
    expect(bins.reduce((sum, bin) => sum + bin.views, 0)).toBe(10);
  });

  it('keeps zero-view days inside their bins as zero contribution', () => {
    const report = computeRangeReport([], widgets, NOW, '30d');
    const bins = binDaily(report.daily, 10);
    expect(bins.every((bin) => bin.views === 0)).toBe(true);
    expect(bins).toHaveLength(10);
  });

  it('handles an empty input without inventing rows', () => {
    expect(binDaily([], 10)).toEqual([]);
  });
});

describe('formatting helpers', () => {
  it('formats view counts with locale grouping', () => {
    expect(formatViews(1234567)).toBe('1,234,567');
  });

  it('formats UTC day keys as short labels', () => {
    expect(formatDayLabel('2026-12-17')).toBe('Dec 17');
  });
});
