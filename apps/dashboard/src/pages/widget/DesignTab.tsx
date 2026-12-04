/**
 * Widget Design tab — the entry point to the Widget Customizer (WP-16).
 *
 * Previously a placeholder. It now loads the widget and exposes a "Customize"
 * button that opens the designer modal dialog. The dialog edits a typed
 * {@link WidgetConfig} and persists it to `widgets.config` on Save.
 *
 * Capability gating: only roles holding `widget.design.edit` (editor/owner) can
 * open or save the designer; viewers and announcement managers see a read-only
 * notice. The client gate is advisory UX — RLS enforces the same rule on write.
 */
import { useState } from 'react';
import { useParams } from 'react-router-dom';
import type { WidgetConfig } from '@announceit/types';
import { Button, Spinner, StatusMessage } from '@announceit/ui';
import { PermissionGate } from '../../auth/PermissionGate.js';
import { useWidget } from '../../widgets/useWidgets.js';
import { renameWidget, updateWidgetConfig } from '../../widgets/widgetsApi.js';
import { WidgetDesignerDialog } from '../../widgets/designer/WidgetDesignerDialog.js';
import { themeById } from '../../widgets/designer/themes.js';

export function DesignTab() {
  const { widgetId = '' } = useParams();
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
    <PermissionGate
      capability="widget.design.edit"
      fallback={
        <StatusMessage tone="info">
          You do not have permission to edit this widget&apos;s design.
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
  );
}
