/** Widget Analytics tab: total/monthly/per-widget views for this widget (WP-10). */
import { EmptyState } from '@announceit/ui';

export function AnalyticsTab() {
  return (
    <EmptyState
      title="No analytics yet"
      description="Views will appear here once your embedded widget starts receiving traffic."
    />
  );
}
