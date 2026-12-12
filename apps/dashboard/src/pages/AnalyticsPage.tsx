/**
 * Top-level Analytics page: fixed-range usage shape across every widget the
 * signed-in user can access (reworked for
 * plan:billing-analytics-account-refresh).
 *
 * Fixed ranges only — `7D / 30D / Month / All`, default `30D` — synced to the
 * `?range=` URL param so support and users can share views. There is no custom
 * date-range picker and no charting library. Read-only and INFORMATIONAL —
 * not the billing source of truth (Stripe is).
 */
import { useMemo, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { EmptyState, FilterChips, Spinner, StatusMessage } from '@announceit/ui';
import { Page } from '../components/Page.js';
import { AnalyticsDashboard } from '../analytics/AnalyticsDashboard.js';
import { useAnalytics } from '../analytics/useAnalytics.js';
import { computeRangeReport, parseAnalyticsRange } from '../analytics/metrics.js';

const RANGE_OPTIONS = [
  { value: '7d', label: '7D' },
  { value: '30d', label: '30D' },
  { value: 'month', label: 'Month' },
  { value: 'all', label: 'All' },
];

export function AnalyticsPage() {
  const { events, widgets, loading, error, reload } = useAnalytics();
  const [searchParams, setSearchParams] = useSearchParams();
  const range = parseAnalyticsRange(searchParams.get('range'));

  const report = useMemo(
    () => computeRangeReport(events, widgets, new Date(), range),
    [events, widgets, range],
  );

  function handleRangeChange(next: string) {
    // Default range drops the param so shared links stay clean.
    setSearchParams(next === '30d' ? {} : { range: next }, { replace: true });
  }

  let body: ReactNode;
  if (loading) {
    body = <Spinner label="Loading analytics" />;
  } else if (error) {
    body = (
      <StatusMessage tone="error">
        {error}{' '}
        <button type="button" className="font-semibold underline" onClick={reload}>
          Try again
        </button>
      </StatusMessage>
    );
  } else if (widgets.length === 0 && !report.hasAnyData) {
    body = (
      <EmptyState
        title="No analytics yet"
        description="Once your widgets receive traffic, view metrics will appear here."
        action={
          <Link to="/widgets" className="font-semibold text-primary underline">
            Open widgets
          </Link>
        }
      />
    );
  } else {
    body = <AnalyticsDashboard report={report} />;
  }

  return (
    <Page
      title="Analytics"
      subtitle="Views across widgets you can access."
      actions={
        <FilterChips
          label="Range"
          value={range}
          onValueChange={handleRangeChange}
          options={RANGE_OPTIONS}
        />
      }
    >
      {body}
    </Page>
  );
}
