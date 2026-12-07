/**
 * Interim widget design route (`/widgets/:id/design`) — plan:widget-page.
 *
 * This is the pre-existing DesignTab content re-homed as a standalone page so
 * the canonical route exists and old `/design` deep links keep working. The
 * full-screen designer conversion (page-context canvas, design/code switch)
 * is a separate story (`plan:designer-route`); this page only preserves the
 * current capability: theme summary + the Customize modal.
 *
 * Capability gating: only roles holding `widget.design.edit` (editor/owner)
 * can open or save the designer; viewers and announcement managers see the
 * read-only explanatory variant — deep links never 404 solely because of
 * role. The client gate is advisory UX — RLS enforces the same rule on write.
 */
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { WidgetConfig } from '@announceit/types';
import { Button, Spinner, StatusMessage } from '@announceit/ui';
import { PermissionGate } from '../../auth/PermissionGate.js';
import { WidgetRoleProvider } from '../../auth/WidgetRoleContext.js';
import { useWidget } from '../../widgets/useWidgets.js';
import { renameWidget, updateWidgetConfig } from '../../widgets/widgetsApi.js';
import { WidgetDesignerDialog } from '../../widgets/designer/WidgetDesignerDialog.js';
import { themeById } from '../../widgets/designer/themes.js';
import { BackArrowIcon } from './widgetIcons.js';

export function WidgetDesignPage() {
  const { widgetId = '' } = useParams();
  return (
    <WidgetRoleProvider widgetId={widgetId}>
      <WidgetDesignBody widgetId={widgetId} />
    </WidgetRoleProvider>
  );
}

function WidgetDesignBody({ widgetId }: { readonly widgetId: string }) {
  const { widget, loading, error, setWidget } = useWidget(widgetId);
  const [open, setOpen] = useState(false);

  if (loading) return <Spinner label="Loading widget" />;
  if (error) return <StatusMessage tone="error">{error}</StatusMessage>;
  if (!widget) return <StatusMessage tone="error">Widget not found.</StatusMessage>;

  async function handleSave(config: WidgetConfig): Promise<void> {
    const updated = await updateWidgetConfig(widgetId, config);
    setWidget(updated);
  }

  // Rename is its own persistence call; the designer invokes it from Save only
  // when the name actually changed (keeps API usage minimal).
  async function handleRename(name: string): Promise<void> {
    const updated = await renameWidget(widgetId, name);
    setWidget(updated);
  }

  const theme = themeById(widget.config.themeId);

  return (
    <section>
      <Link
        to={`/widgets/${widgetId}`}
        className="
          mb-4 inline-flex items-center gap-1.5 text-caption font-semibold text-muted
          hover:text-foreground
        "
      >
        <BackArrowIcon className="size-4" />
        {widget.name}
      </Link>
      <PermissionGate
        capability="widget.design.edit"
        fallback={
          <StatusMessage tone="info">
            You do not have permission to edit this widget&apos;s design. The widget owner controls
            the design.
          </StatusMessage>
        }
      >
        <div>
          <p>
            Active theme: <strong>{theme.label}</strong>
            {widget.config.customCss ? ' · custom CSS applied' : ''}
          </p>
          <Button onClick={() => setOpen(true)}>Customize</Button>
        </div>

        {open ? (
          <WidgetDesignerDialog
            widgetId={widget.id}
            widgetName={widget.name}
            widgetType={widget.type}
            config={widget.config}
            onClose={() => setOpen(false)}
            onSave={handleSave}
            onRename={handleRename}
          />
        ) : null}
      </PermissionGate>
    </section>
  );
}
