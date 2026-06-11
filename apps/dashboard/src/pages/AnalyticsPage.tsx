/**
 * Top-level Analytics page (WP-10): account-wide Total / Monthly / per-widget
 * views aggregated across every widget the user can see.
 *
 * Shares the SAME data hook (`useAnalytics`) and presentation component
 * (`AnalyticsDashboard`) as the widget-detail Analytics tab, so the two read as
 * one system rather than two. Read-only and INFORMATIONAL — not the billing
 * source of truth (Stripe is).
 */
import { EmptyState, Spinner, StatusMessage } from '@announceit/ui';
import { Page } from '../components/Page.js';
import { AnalyticsDashboard } from '../analytics/AnalyticsDashboard.js';
import { useAnalytics } from '../analytics/useAnalytics.js';

export function AnalyticsPage() {
  const { summary, loading, error } = useAnalytics();

  return (
    <Page title="Analytics" subtitle="Total, monthly, and per-widget views across your account.">
      {loading ? (
        <Spinner label="Loading analytics" />
      ) : error ? (
        <StatusMessage tone="error">{error}</StatusMessage>
      ) : !summary || !summary.hasData ? (
        <EmptyState
          title="No analytics data yet"
          description="Once your widgets receive traffic, view metrics will appear here."
        />
      ) : (
        <AnalyticsDashboard summary={summary} perWidgetTitle="Views by widget" perWidgetLinks />
      )}
    </Page>
  );
}
