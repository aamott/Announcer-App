/**
 * Overview: the canonical signed-in landing page (/overview). Gives immediate
 * access to content creation and preserves the cross-widget "Recent Activity"
 * model (plans/ui-design-core.md) while Phase 1 populates it with announcements only.
 *
 * Owned by the shell (UI-A); WP-08 (Content) wires real recent activity, WP-11
 * wires billing warnings. Per plans/phase-1-ui-pages.md this surface
 * must avoid chatty API usage — prefer already-loaded summaries over per-widget
 * requests. Content creation is cross-widget: it is offered only when at least
 * one widget grants `announcement.create` under the user's role on THAT widget
 * (never a global role), resolved through the single batched account role query.
 */
import { useNavigate } from 'react-router-dom';
import { Button, EmptyState } from '@announceit/ui';
import { Page } from '../components/Page.js';
import { useWidgets } from '../widgets/useWidgets.js';
import { usePublishableWidgets } from '../content/usePublishableWidgets.js';

export function OverviewPage() {
  const navigate = useNavigate();
  const { widgets } = useWidgets();
  // Fails closed while the batched role map resolves: the create entry points
  // simply stay hidden until publishability is known.
  const { canPublishAnywhere } = usePublishableWidgets(widgets);

  return (
    <Page
      title="Overview"
      subtitle="Publish content and review recent activity."
      actions={
        canPublishAnywhere ? (
          <Button onClick={() => navigate('/content?create=1')}>+ Create Content</Button>
        ) : null
      }
    >
      {/* TODO(WP-08): recent announcement activity; TODO(WP-11): billing warnings. */}
      <EmptyState
        title="No recent activity yet"
        description="Create your first announcement to see it appear here."
        action={
          canPublishAnywhere ? (
            <Button variant="secondary" onClick={() => navigate('/content?create=1')}>
              New Announcement
            </Button>
          ) : undefined
        }
      />
    </Page>
  );
}
