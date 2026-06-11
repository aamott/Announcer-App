/**
 * Top-level Analytics: total views, monthly views, per-widget views (WP-10).
 * Structurally related to the widget-level Analytics tab (shared components).
 * Informational only — NOT the billing source of truth.
 */
import { EmptyState } from '@announceit/ui';
import { Page } from '../components/Page.js';

export function AnalyticsPage() {
  return (
    <Page title="Analytics" subtitle="Total, monthly, and per-widget views across your account.">
      <EmptyState
        title="No analytics data yet"
        description="Once your widgets receive traffic, view metrics will appear here."
      />
    </Page>
  );
}
