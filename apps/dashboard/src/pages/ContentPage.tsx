/**
 * Content Hub: the primary Phase 1 workspace. Centralized announcement
 * management across all announcement widgets, with filter-by-widget.
 *
 * Stub owned by the shell. WP-08 implements: cross-widget list, widget filter,
 * create/edit/delete (role-gated), and the shared editor shell. The filter +
 * "Create Content" structure is preserved for future widget types.
 */
import { EmptyState, Button } from '@announceit/ui';
import { PermissionGate } from '../auth/PermissionGate.js';
import { Page } from '../components/Page.js';

export function ContentPage() {
  return (
    <Page
      title="Content"
      subtitle="Manage announcements across all of your widgets."
      actions={
        <PermissionGate capability="announcement.create">
          <Button>+ Create Content</Button>
        </PermissionGate>
      }
    >
      {/* TODO(WP-08): filter bar (widget, published state, date range) + content list. */}
      <EmptyState
        title="No announcements yet"
        description="Select a widget and publish your first announcement."
      />
    </Page>
  );
}
