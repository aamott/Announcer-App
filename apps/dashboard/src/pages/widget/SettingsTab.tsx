/**
 * Widget Settings tab (WP-07): name edit, embed-code access, and destructive
 * delete. Loads the widget, wires the data layer, and navigates back to the
 * widgets list after a successful delete. The presentational UI + role gating
 * live in `WidgetSettings`.
 */
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import type { WidgetLifecycleAction } from '@announceit/types';
import { Spinner, StatusMessage } from '@announceit/ui';
import { useWidget } from '../../widgets/useWidgets.js';
import { changeWidgetLifecycle, deleteWidget, renameWidget } from '../../widgets/widgetsApi.js';
import { WidgetSettings } from '../../widgets/WidgetSettings.js';

export function SettingsTab() {
  const { widgetId = '' } = useParams();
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
    <WidgetSettings
      widget={widget}
      busy={busy}
      error={actionError}
      notice={notice}
      onRename={handleRename}
      onDelete={handleDelete}
      onLifecycle={handleLifecycle}
    />
  );
}
