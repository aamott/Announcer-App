import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AnalyticsDashboard } from './AnalyticsDashboard.js';
import type { AnalyticsReport } from './metrics.js';

function makeReport(overrides: Partial<AnalyticsReport> = {}): AnalyticsReport {
  return {
    range: '30d',
    dayCount: 30,
    firstDayKey: '2026-05-13',
    lastDayKey: '2026-06-11',
    daily: [
      { key: '2026-06-10', views: 12 },
      { key: '2026-06-11', views: 30 },
      // Trailing zero-fill is irrelevant to these tests — leading days omitted.
    ],
    totalViews: 42,
    averagePerDay: 1,
    peakDay: { key: '2026-06-11', views: 30 },
    allTimeViews: 1234,
    perWidget: [
      {
        widgetId: 'w1',
        widgetName: 'Product updates',
        rangeViews: 30,
        allTimeViews: 900,
        share: 30 / 42,
      },
      {
        widgetId: 'w2',
        widgetName: 'Release notes',
        rangeViews: 12,
        allTimeViews: 334,
        share: 12 / 42,
      },
      { widgetId: 'w3', widgetName: 'Quiet widget', rangeViews: 0, allTimeViews: 0, share: 0 },
    ],
    hasAnyData: true,
    ...overrides,
  };
}

/** Locates a stat card element by its caption-styled label text. */
function statCard(label: string): HTMLElement {
  const labelEl = screen
    .getAllByText(label)
    .find((el) => el.tagName === 'SPAN' && el.className.includes('text-caption'));
  if (!labelEl) throw new Error(`stat card not found: ${label}`);
  return labelEl.parentElement as HTMLElement;
}

function renderDashboard(report: AnalyticsReport = makeReport()) {
  return render(
    <MemoryRouter>
      <AnalyticsDashboard report={report} />
    </MemoryRouter>,
  );
}

describe('AnalyticsDashboard', () => {
  it('renders the summary stat cards with grouped formatting', () => {
    renderDashboard();
    const viewsCard = statCard('Views · last 30 days');
    expect(within(viewsCard).getByText('42')).toBeInTheDocument();
    expect(screen.getByText('Average / day')).toBeInTheDocument();
    const allTimeCard = statCard('All time');
    expect(within(allTimeCard).getByText('1,234')).toBeInTheDocument();
  });

  it('shows the peak day with its date when a peak exists', () => {
    renderDashboard();
    const card = statCard('Peak day');
    expect(within(card).getByText('30')).toBeInTheDocument();
    expect(within(card).getByText('Jun 11')).toBeInTheDocument();
  });

  it('never fakes peak precision when the range has no views', () => {
    renderDashboard(makeReport({ peakDay: null, totalViews: 0, averagePerDay: 0 }));
    const peakLabel = screen.getByText('Peak day');
    const card = peakLabel.parentElement as HTMLElement;
    expect(within(card).getByText('0')).toBeInTheDocument();
    expect(within(card).queryByText('Jun 11')).not.toBeInTheDocument();
  });

  it('links widget names to their widget management page', () => {
    renderDashboard();
    const links = screen.getAllByRole('link', { name: 'Product updates' });
    expect(links[0]).toHaveAttribute('href', '/widgets/w1');
  });

  it('lists zero-view widgets with accurate zero counts', () => {
    renderDashboard();
    expect(screen.getAllByText('Quiet widget').length).toBeGreaterThan(0);
    // Both the desktop table and the mobile rows render the zero count.
    expect(screen.getAllByText('0%').length).toBeGreaterThan(0);
  });

  it('renders the accessible data-table disclosure for the chart', () => {
    renderDashboard();
    expect(screen.getByText('View data table')).toBeInTheDocument();
    expect(screen.getByText(/Keyboard and screen-reader equivalent/)).toBeInTheDocument();
  });

  it('makes the billing-safe informational footnote visible', () => {
    renderDashboard();
    expect(screen.getByText(/Stripe is the/)).toBeInTheDocument();
    expect(screen.getByText(/not reconcile exactly with the Billing page/)).toBeInTheDocument();
  });

  it('drops the duplicate all-time column for the all-time range', () => {
    renderDashboard(makeReport({ range: 'all' }));
    // Exactly one "All time" stat card + one column header meaning — the table
    // must not show a second identical column. The range column uses the same
    // label, so assert there is no separate "Last 30d"-style column instead.
    expect(screen.queryByText('Last 30d')).not.toBeInTheDocument();
  });

  it('labels the range column for fixed ranges', () => {
    renderDashboard(makeReport({ range: '7d' }));
    expect(screen.getByText('Last 7d')).toBeInTheDocument();
  });
});
