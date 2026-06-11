/**
 * Home: immediate access to content creation + recent announcement activity.
 * Layout preserves the cross-widget "Recent Activity" model (UI_DESIGN.md) while
 * Phase 1 populates it with announcements only.
 *
 * Owned by the shell; WP-08 (Content) wires real recent activity, WP-11 wires
 * billing warnings.
 */
import { useNavigate } from 'react-router-dom';
import { Button, EmptyState } from '@announceit/ui';
import { PermissionGate } from '../auth/PermissionGate.js';
import { Page } from '../components/Page.js';

export function HomePage() {
  const navigate = useNavigate();
  return (
    <Page
      title="Home"
      subtitle="Publish content and review recent activity."
      actions={
        <PermissionGate capability="announcement.create">
          <Button onClick={() => navigate('/content?create=1')}>+ Create Content</Button>
        </PermissionGate>
      }
    >
      {/* TODO(WP-08): recent announcement activity; TODO(WP-11): billing warnings. */}
      <EmptyState
        title="No recent activity yet"
        description="Create your first announcement to see it appear here."
        action={
          <PermissionGate capability="announcement.create">
            <Button variant="secondary" onClick={() => navigate('/content?create=1')}>
              New Announcement
            </Button>
          </PermissionGate>
        }
      />
    </Page>
  );
}
