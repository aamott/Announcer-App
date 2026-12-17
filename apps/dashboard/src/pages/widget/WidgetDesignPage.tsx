/**
 * Canonical widget designer route (`/widgets/:id/design`).
 *
 * The route is the whole designer surface — there is no modal or retired Design
 * tab behind it. Only roles holding `widget.design.edit` receive editing
 * controls; viewers and announcement managers keep a working deep link and a
 * read-only explanatory designer. The client gate is advisory UX — RLS and
 * API-owned writes remain the authorization boundary.
 */
import { useParams } from 'react-router-dom';
import type { WidgetConfig } from '@announceit/types';
import { Spinner, StatusMessage } from '@announceit/ui';
import { can } from '@announceit/permissions';
import { useWidgetRole, WidgetRoleProvider } from '../../auth/WidgetRoleContext.js';
import { useWidget } from '../../widgets/useWidgets.js';
import { updateWidgetConfig } from '../../widgets/widgetsApi.js';
import type { WidgetDesignPatch } from '../../widgets/designer/config.js';
import { WidgetDesigner } from '../../widgets/designer/WidgetDesigner.js';

export function WidgetDesignPage() {
  const { widgetId = '' } = useParams();
  return (
    <WidgetRoleProvider widgetId={widgetId}>
      <WidgetDesignBody key={widgetId} widgetId={widgetId} />
    </WidgetRoleProvider>
  );
}

function WidgetDesignBody({ widgetId }: { readonly widgetId: string }) {
  const { widget, loading, error, setWidget } = useWidget(widgetId);
  const widgetRole = useWidgetRole();

  if (loading) return <Spinner label="Loading widget" />;
  if (error) return <StatusMessage tone="error">{error}</StatusMessage>;
  if (!widget) return <StatusMessage tone="error">Widget not found.</StatusMessage>;
  if (widgetRole?.status === 'loading') return <Spinner label="Loading widget permissions" />;
  if (widgetRole?.status === 'error') {
    return <StatusMessage tone="error">Unable to load widget permissions.</StatusMessage>;
  }

  const currentWidget = widget;

  async function handleSave(
    patch: WidgetDesignPatch,
    reviewed?: WidgetConfig,
  ): Promise<WidgetConfig> {
    const updated = reviewed
      ? await updateWidgetConfig(widgetId, patch, reviewed, true)
      : await updateWidgetConfig(widgetId, patch, currentWidget.config);
    setWidget(updated);
    return updated.config;
  }

  const canEdit = Boolean(
    widgetRole?.status === 'ready' && widgetRole.role && can(widgetRole.role, 'widget.design.edit'),
  );

  return (
    <WidgetDesigner
      widgetId={widget.id}
      widgetName={widget.name}
      widgetType={widget.type}
      active={widget.status === 'active'}
      config={widget.config}
      canEdit={canEdit}
      onSave={handleSave}
    />
  );
}
