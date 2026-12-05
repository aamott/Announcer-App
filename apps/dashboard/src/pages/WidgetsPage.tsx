/**
 * Widgets page (WP-07): a responsive grid of widget cards with create / clone /
 * delete actions and quick entry into each widget's detail sections. Loading,
 * error, and empty states use the shared UI primitives. Widget creation is an
 * account-level action gated only by the per-tier owned-widget cap; per-card
 * mutations stay role-gated via `PermissionGate` inside each card's own widget
 * scope. Both are UX only — RLS enforces authorization server-side.
 *
 * Widget CRUD goes through the browser Supabase client (see `widgetsApi`); the
 * API worker is reserved for Stripe secret operations.
 */
import { useMemo, useState } from 'react';
import type { Widget, WidgetLifecycleAction, WidgetType } from '@announceit/types';
import { TIER_LIMITS } from '@announceit/types';
import { canCreateWidget } from '@announceit/permissions';
import { Button, EmptyState, Spinner, StatusMessage } from '@announceit/ui';
import { useSession } from '../auth/SessionContext.js';
import { Page } from '../components/Page.js';
import { useWidgets } from '../widgets/useWidgets.js';
import {
  createWidget,
  cloneWidget,
  deleteWidget,
  changeWidgetLifecycle,
} from '../widgets/widgetsApi.js';
import { WidgetCard } from '../widgets/WidgetCard.js';
import { CreateWidgetWizard } from '../widgets/CreateWidgetWizard.js';

export function WidgetsPage() {
  const { user, tier } = useSession();
  const { widgets, loading, error, reload } = useWidgets();
  const [wizardOpen, setWizardOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const ownerId = user?.id ?? '';
  // Caps count OWNED live widgets only: collaborations don't consume the owner's
  // cap; drafts and archived widgets do; hidden soft-deleted tombstones do not.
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
      setNotice(
        `Deleted “${widget.name}”. It no longer renders on embedded sites; ` +
          'contact support if you need it restored.',
      );
      reload();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Failed to delete widget.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleLifecycle(widget: Widget, action: WidgetLifecycleAction): Promise<void> {
    setBusyId(widget.id);
    setActionError(null);
    setNotice(null);
    try {
      await changeWidgetLifecycle(widget.id, action);
      setNotice(
        action === 'archive'
          ? `Archived “${widget.name}”. It no longer renders on embedded sites.`
          : `Restored “${widget.name}” to active.`,
      );
      reload();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Failed to update the widget.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <Page
      title="Widgets"
      subtitle="Create and configure your announcement widgets."
      actions={
        // Creating a widget is an account-level action, not a widget-scoped one:
        // any authenticated user may create their own widget (becoming its owner)
        // even when they are only a viewer on someone else's widget. The only
        // client-side constraint is the owned-widget tier cap; RLS/server enforce
        // the real boundary.
        <Button disabled={atCap} onClick={() => setWizardOpen(true)}>
          + New Widget
        </Button>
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
            <Button disabled={atCap} onClick={() => setWizardOpen(true)}>
              Create your first widget
            </Button>
          }
        />
      ) : (
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {widgets.map((widget) => (
            <WidgetCard
              key={widget.id}
              widget={widget}
              busy={busyId === widget.id}
              onClone={handleClone}
              onDelete={handleDelete}
              onLifecycle={handleLifecycle}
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
