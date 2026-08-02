/**
 * Overview: the canonical signed-in landing page (/overview). Gives immediate
 * access to content creation and preserves the cross-widget "Recent Activity"
 * model (plans/ui-design-core.md) while Phase 1 populates it with announcements only.
 *
 * Owned by the shell (UI-A); WP-08 (Content) wires real recent activity, WP-11
 * wires billing warnings. Per plans/phase-1-ui-pages.md this surface
 * must avoid chatty API usage — prefer already-loaded summaries over per-widget
 * requests.
 */
import { useNavigate } from 'react-router-dom';
import { Button, EmptyState } from '@announceit/ui';
import { PermissionGate } from '../auth/PermissionGate.js';
import { Page } from '../components/Page.js';

export function OverviewPage() {
  const navigate = useNavigate();
  return (
    <Page
      title="Overview"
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
