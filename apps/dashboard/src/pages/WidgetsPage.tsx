/**
 * Widgets page (WP-07): a responsive grid of widget cards with create / clone /
 * delete actions and quick entry into each widget's detail sections. Loading,
 * error, and empty states use the shared UI primitives. Per-tier widget caps are
 * enforced via `@announceit/permissions`; role gating is applied via
 * `PermissionGate`. Both are UX only — RLS enforces authorization server-side.
 *
 * Widget CRUD goes through the browser Supabase client (see `widgetsApi`); the
 * API worker is reserved for Stripe secret operations.
 */
import { useMemo, useState } from 'react';
import type { Widget, WidgetType } from '@announceit/types';
import { TIER_LIMITS } from '@announceit/types';
import { canCreateWidget } from '@announceit/permissions';
import { Button, EmptyState, Spinner, StatusMessage } from '@announceit/ui';
import { PermissionGate } from '../auth/PermissionGate.js';
import { useSession } from '../auth/SessionContext.js';
import { Page } from '../components/Page.js';
import { useWidgets } from '../widgets/useWidgets.js';
import { createWidget, cloneWidget, deleteWidget } from '../widgets/widgetsApi.js';
import { WidgetCard } from '../widgets/WidgetCard.js';
import { CreateWidgetWizard } from '../widgets/CreateWidgetWizard.js';
import styles from './WidgetsPage.module.css';

export function WidgetsPage() {
  const { user, tier } = useSession();
  const { widgets, loading, error, reload } = useWidgets();
  const [wizardOpen, setWizardOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const ownerId = user?.id ?? '';
  // Caps count OWNED widgets only (collaborations don't consume the owner's cap).
  const ownedCount = useMemo(
    () => widgets.filter((w) => w.ownerId === ownerId).length,
    [widgets, ownerId],
  );
  const atCap = !canCreateWidget(tier, ownedCount);
  const capMessage = `You have reached the ${tier} plan limit of ${TIER_LIMITS[tier].maxWidgets} widgets. Delete a widget or upgrade your plan to add more.`;

  async function handleCreate(input: { name: string; type: WidgetType }): Promise<Widget> {
    const widget = await createWidget({ ownerId, name: input.name, type: input.type });
    return widget;
  }

  async function handleClone(widget: Widget): Promise<void> {
    setBusyId(widget.id);
    setActionError(null);
    setNotice(null);
    if (atCap) {
      setActionError(capMessage);
      setBusyId(null);
      return;
    }
    try {
      const clone = await cloneWidget(widget.id, ownerId);
      setNotice(`Cloned “${widget.name}” as “${clone.name}”.`);
      reload();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Failed to clone widget.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(widget: Widget): Promise<void> {
    setBusyId(widget.id);
    setActionError(null);
    setNotice(null);
    try {
      await deleteWidget(widget.id);
      setNotice(`Deleted “${widget.name}”.`);
      reload();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Failed to delete widget.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <Page
      title="Widgets"
      subtitle="Create and configure your announcement widgets."
      actions={
        <PermissionGate
          capability="widget.clone"
          fallback={<Button disabled>+ New Widget</Button>}
        >
          <Button disabled={atCap} onClick={() => setWizardOpen(true)}>
            + New Widget
          </Button>
        </PermissionGate>
      }
    >
      {atCap ? <StatusMessage tone="warning">{capMessage}</StatusMessage> : null}
      {notice ? <StatusMessage tone="success">{notice}</StatusMessage> : null}
      {actionError ? <StatusMessage tone="error">{actionError}</StatusMessage> : null}

      {loading ? (
        <Spinner label="Loading widgets" />
      ) : error ? (
        <StatusMessage tone="error">{error}</StatusMessage>
      ) : widgets.length === 0 ? (
        <EmptyState
          title="No widgets yet"
          description="Create a widget, customize it, and copy the embed code to add it to your site."
          action={
            <PermissionGate capability="widget.clone">
              <Button disabled={atCap} onClick={() => setWizardOpen(true)}>
                Create your first widget
              </Button>
            </PermissionGate>
          }
        />
      ) : (
        <div className={styles.grid}>
          {widgets.map((widget) => (
            <WidgetCard
              key={widget.id}
              widget={widget}
              busy={busyId === widget.id}
              onClone={handleClone}
              onDelete={handleDelete}
            />
          ))}
        </div>
      )}

      <CreateWidgetWizard
        isOpen={wizardOpen}
        onClose={() => setWizardOpen(false)}
        onCreate={handleCreate}
        onCreated={() => reload()}
        canCreate={!atCap}
        capMessage={capMessage}
      />
    </Page>
  );
}
