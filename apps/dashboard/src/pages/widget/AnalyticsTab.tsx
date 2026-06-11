/**
 * Widget Analytics tab (WP-10): Total / Monthly / Widget views scoped to one
 * widget.
 *
 * Reuses the SAME data hook (`useAnalytics`) and presentation component
 * (`AnalyticsDashboard`) as the top-level `/analytics` page — only the scope
 * differs — so both placements stay structurally identical. Read-only and
 * INFORMATIONAL; not the billing source of truth (Stripe is).
 *
 * Analytics is viewable by every role (viewers included), so the
 * `analytics.view` gate below always passes today; it is kept for parity with
 * server-side RLS and so the rule stays in one place if roles ever change.
 */
import { useParams } from 'react-router-dom';
import { EmptyState, Spinner, StatusMessage } from '@announceit/ui';
import { PermissionGate } from '../../auth/PermissionGate.js';
import { AnalyticsDashboard } from '../../analytics/AnalyticsDashboard.js';
import { useAnalytics } from '../../analytics/useAnalytics.js';

export function AnalyticsTab() {
  const { widgetId = '' } = useParams();
  const { summary, loading, error } = useAnalytics({ widgetId });

  return (
    <PermissionGate
      capability="analytics.view"
      fallback={
        <StatusMessage tone="info">You do not have permission to view analytics.</StatusMessage>
      }
    >
      {loading ? (
        <Spinner label="Loading analytics" />
      ) : error ? (
        <StatusMessage tone="error">{error}</StatusMessage>
      ) : !summary || !summary.hasData ? (
        <EmptyState
          title="No analytics yet"
          description="Views will appear here once your embedded widget starts receiving traffic."
        />
      ) : (
        <AnalyticsDashboard summary={summary} perWidgetTitle="Widget views" />
      )}
    </PermissionGate>
  );
}
