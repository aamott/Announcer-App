/**
 * Widgets: manage widgets and enter widget-specific sections. Card/grid + tab
 * structure preserved for all widget types; Phase 1 shows announcement widgets.
 *
 * Stub owned by the shell. WP-07 implements CRUD, clone, share, the creation
 * wizard, and the widget grid. Cards link into the widget-detail tab shell.
 */
import { Link } from 'react-router-dom';
import { Button, EmptyState } from '@announceit/ui';
import { PermissionGate } from '../auth/PermissionGate.js';
import { Page } from '../components/Page.js';

export function WidgetsPage() {
  return (
    <Page
      title="Widgets"
      subtitle="Create and configure your announcement widgets."
      actions={
        <PermissionGate
          capability="widget.clone"
          fallback={<Button disabled>+ New Widget</Button>}
        >
          {/* TODO(WP-07): launch the 4-step creation wizard. */}
          <Button>+ New Widget</Button>
        </PermissionGate>
      }
    >
      {/* TODO(WP-07): widget grid. Demo link into the detail shell below. */}
      <EmptyState
        title="No widgets yet"
        description="Create a widget, customize it, and copy the embed code."
        action={
          <Link to="/widgets/demo/content">
            <Button variant="secondary">Open demo widget</Button>
          </Link>
        }
      />
    </Page>
  );
}
