/**
 * Interim widget settings route (`/widgets/:id/settings`) — plan:widget-page.
 *
 * The pre-existing SettingsTab orchestration re-homed as a standalone page so
 * the canonical route exists and old `/settings` deep links keep working. The
 * sectioned settings redesign (General / Install / Lifecycle-Danger, with the
 * editor-role section degradation) is a separate story
 * (`plan:widget-settings-page`); this page preserves today's capabilities:
 * rename, embed-code access, lifecycle, and delete — plus the serve
 * verification facts that used to live on the retired Overview tab.
 */
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { WidgetLifecycleAction } from '@announceit/types';
import { Spinner, StatusMessage } from '@announceit/ui';
import { WidgetRoleProvider } from '../../auth/WidgetRoleContext.js';
import { useWidget } from '../../widgets/useWidgets.js';
import { changeWidgetLifecycle, deleteWidget, renameWidget } from '../../widgets/widgetsApi.js';
import { WidgetSettings } from '../../widgets/WidgetSettings.js';
import { EmbedVerificationStatus } from '../../widgets/EmbedVerificationStatus.js';
import { BackArrowIcon } from './widgetIcons.js';

export function WidgetSettingsPage() {
  const { widgetId = '' } = useParams();
  return (
    <WidgetRoleProvider widgetId={widgetId}>
      <WidgetSettingsBody widgetId={widgetId} />
    </WidgetRoleProvider>
  );
}

function WidgetSettingsBody({ widgetId }: { readonly widgetId: string }) {
  const navigate = useNavigate();
  const { widget, loading, error, reload, setWidget } = useWidget(widgetId);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  if (loading) return <Spinner label="Loading widget" />;
  if (error) return <StatusMessage tone="error">{error}</StatusMessage>;
  if (!widget) return <StatusMessage tone="error">Widget not found.</StatusMessage>;

  async function handleRename(name: string): Promise<void> {
    setBusy(true);
    setActionError(null);
    setNotice(null);
    try {
      setWidget(await renameWidget(widgetId, name));
      setNotice('Widget name saved.');
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Failed to rename widget.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(): Promise<void> {
    setBusy(true);
    setActionError(null);
    setNotice(null);
    try {
      await deleteWidget(widgetId);
      navigate('/widgets');
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Failed to delete widget.');
      setBusy(false);
    }
  }

  async function handleLifecycle(action: WidgetLifecycleAction): Promise<void> {
    setBusy(true);
    setActionError(null);
    setNotice(null);
    try {
      await changeWidgetLifecycle(widgetId, action);
      reload();
      setNotice(
        action === 'activate'
          ? 'Widget is now active and rendering on embedded sites.'
          : action === 'draft'
            ? 'Widget unpublished to draft. Embedded sites render nothing yet.'
            : 'Widget archived. Embedded sites no longer render it.',
      );
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Failed to update the widget lifecycle.');
    } finally {
      setBusy(false);
    }
  }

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
      <div className="mb-4">
        <EmbedVerificationStatus firstServedAt={widget.firstServedAt} />
      </div>
      <WidgetSettings
        widget={widget}
        busy={busy}
        error={actionError}
        notice={notice}
        onRename={handleRename}
        onDelete={handleDelete}
        onLifecycle={handleLifecycle}
      />
    </section>
  );
}
