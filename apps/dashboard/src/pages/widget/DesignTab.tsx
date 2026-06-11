/**
 * Widget Design tab — the Widget Customizer.
 *
 * DEFERRED (see plan docs/PHASE_1_BUILD_PLAN.md §5 / WP-16). A detailed design
 * spec (themes, custom HTML, custom CSS, live preview) will be supplied later.
 *
 * The tab and the typed WidgetConfig contract exist now so the customizer can be
 * added without structural rework. Do NOT build the theme gallery / CSS editor /
 * live preview until the design spec lands. The widget runtime already reads
 * WidgetConfig.themeId + customCss when rendering.
 */
import { StatusMessage } from '@announceit/ui';
import { PermissionGate } from '../../auth/PermissionGate.js';

export function DesignTab() {
  return (
    <PermissionGate
      capability="widget.design.edit"
      fallback={<StatusMessage tone="info">You do not have permission to edit design.</StatusMessage>}
    >
      <StatusMessage tone="info">
        Design customizer coming soon. Theme, colors, typography, and custom CSS will be configured
        here once the detailed design is finalized.
      </StatusMessage>
    </PermissionGate>
  );
}
