/** Widget Content tab: manage announcements for this widget (WP-08). */
import { EmptyState, Button } from '@announceit/ui';
import { PermissionGate } from '../../auth/PermissionGate.js';

export function ContentTab() {
  return (
    <EmptyState
      title="No announcements for this widget"
      description="Announcements you publish here are delivered by the embedded widget."
      action={
        <PermissionGate capability="announcement.create">
          <Button>+ New Announcement</Button>
        </PermissionGate>
      }
    />
  );
}
