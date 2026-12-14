/**
 * Widgets page (`plan:widgets-table`): the approved responsive hybrid — a real
 * sortable table at ≥768px and purpose-built stacked row-cards below 768px,
 * both powered by the same row model (`widgetListModel`). Search, filters,
 * sort, and page are URL-synced; setup-incomplete widgets pin to the top with
 * a warning tint; monthly views load as a second-pass rollup that degrades to
 * `–` without ever blocking the base table.
 *
 * Tier-cap creation behavior and soft-deleted-widget exclusion are unchanged.
 * Per-row mutations stay role-gated (hide, never disable) — advisory only, RLS
 * and the API worker enforce authorization server-side.
 */
import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import type { Widget, WidgetLifecycleAction, WidgetType } from '@announceit/types';
import { TIER_LIMITS } from '@announceit/types';
import { canCreateWidget } from '@announceit/permissions';
import { Button, EmptyState, Skeleton, StatusMessage } from '@announceit/ui';
import { useSession } from '../auth/SessionContext.js';
import { useAccountWidgetRoles } from '../auth/WidgetRoleContext.js';
import { Page } from '../components/Page.js';
import { useWidgets } from '../widgets/useWidgets.js';
import { useWidgetViews } from '../widgets/useWidgetViews.js';
import { useWidgetListState } from '../widgets/useWidgetListState.js';
import { WidgetFilterBar } from '../widgets/WidgetFilterBar.js';
import { WidgetsTableView } from '../widgets/WidgetsTableView.js';
import { WidgetCardsView } from '../widgets/WidgetCardsView.js';
import { WidgetPagination } from '../widgets/WidgetPagination.js';
import {
  createWidget,
  cloneWidget,
  deleteWidget,
  changeWidgetLifecycle,
} from '../widgets/widgetsApi.js';
import { CreateWidgetWizard } from '../widgets/CreateWidgetWizard.js';

export function WidgetsPage() {
  const { user, tier } = useSession();
  const { widgets, loading, error, reload } = useWidgets();
  // Second-pass rollup: only worth the round-trip when there are rows to fill.
  const { viewsByWidgetId } = useWidgetViews(!loading && widgets.length > 0);
  const accountRoles = useAccountWidgetRoles();
  const list = useWidgetListState(widgets, viewsByWidgetId, user?.id ?? '');

  const [wizardOpen, setWizardOpen] = useState(false);
  const [busyIds, setBusyIds] = useState<ReadonlySet<string>>(() => new Set<string>());

  /** Tracks overlapping row mutations independently instead of letting row B re-enable row A. */
  function setRowBusy(widgetId: string, busy: boolean): void {
    setBusyIds((current) => {
      const next = new Set(current);
      if (busy) {
        next.add(widgetId);
      } else {
        next.delete(widgetId);
      }
      return next;
    });
  }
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
  const widgetLimit = TIER_LIMITS[tier].maxWidgets;
  const capMessage = `You have reached the ${tier} plan limit of ${widgetLimit} ${widgetLimit === 1 ? 'widget' : 'widgets'}. Delete a widget or upgrade your plan to add more.`;

  /** Advisory per-widget role lookup — fails closed (null) until the account map resolves. */
  const roleFor = useMemo(
    () => (widget: Widget) => accountRoles.roles?.get(widget.id) ?? null,
    [accountRoles.roles],
  );

  async function handleCreate(input: { name: string; type: WidgetType }): Promise<Widget> {
    const widget = await createWidget({ ownerId, name: input.name, type: input.type });
    return widget;
  }

  async function handleClone(widget: Widget): Promise<void> {
    setRowBusy(widget.id, true);
    setActionError(null);
    setNotice(null);
    if (atCap) {
      setActionError(capMessage);
      setRowBusy(widget.id, false);
      return;
    }
    try {
      const clone = await cloneWidget(widget.id, ownerId);
      setNotice(`Cloned “${widget.name}” as “${clone.name}”.`);
      reload();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Failed to clone widget.');
    } finally {
      setRowBusy(widget.id, false);
    }
  }

  async function handleDelete(widget: Widget): Promise<void> {
    setRowBusy(widget.id, true);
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
      setRowBusy(widget.id, false);
    }
  }

  async function handleLifecycle(widget: Widget, action: WidgetLifecycleAction): Promise<void> {
    setRowBusy(widget.id, true);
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
      setRowBusy(widget.id, false);
    }
  }

  // -------------------------------------------------------------------------
  // Rendered states
  // -------------------------------------------------------------------------

  const rowViewProps = {
    roleFor,
    busyIds,
    onClone: handleClone,
    onDelete: handleDelete,
    onLifecycle: handleLifecycle,
  };

  /** In-context empty-results state: filter chrome stays interactive above it. */
  const emptyResultsContent = (
    <div className="px-4 py-10 text-center">
      <h2 className="m-0 text-title font-semibold text-foreground">
        {list.query.q.trim() !== ''
          ? `No widgets match “${list.query.q.trim()}”.`
          : 'No widgets match these filters.'}
      </h2>
      <p className="mx-auto mt-1 max-w-copy text-body text-muted">
        Try different keywords or clear the search and filters to see all your widgets.
      </p>
      <Button variant="secondary" className="mt-4" onClick={list.clearAll}>
        Clear search and filters
      </Button>
    </div>
  );

  const loadingSkeletons = (
    <div className="flex flex-col gap-3 py-2" role="status" aria-label="Loading widgets">
      {Array.from({ length: 5 }, (_, index) => (
        <Skeleton key={index} className="h-8" />
      ))}
    </div>
  );

  const mobileLoadingSkeletons = (
    <div className="flex flex-col gap-2.5 md:hidden" role="status" aria-label="Loading widgets">
      {Array.from({ length: 3 }, (_, index) => (
        <Skeleton key={index} className="h-24 rounded-card" />
      ))}
    </div>
  );

  const hasWidgets = widgets.length > 0;
  const showListChrome = !loading && !error && hasWidgets;

  let widgetsBody: ReactNode;
  if (loading) {
    widgetsBody = (
      <>
        <WidgetsTableView
          rows={[]}
          sort={{ key: list.query.sort, dir: list.query.dir }}
          onSortChange={(sort, dir) => list.updateQuery({ sort, dir })}
          loading
          loadingContent={loadingSkeletons}
          {...rowViewProps}
        />
        {mobileLoadingSkeletons}
      </>
    );
  } else if (error) {
    widgetsBody = null;
  } else if (!hasWidgets) {
    // No widgets at all: the filter bar is intentionally absent — there is
    // nothing to filter.
    widgetsBody = (
      <EmptyState
        title="No widgets yet"
        description="Create a widget, customize it, and copy the embed code to add it to your site — then update the content anytime from your phone."
        action={
          <Button disabled={atCap} onClick={() => setWizardOpen(true)}>
            Create your first widget
          </Button>
        }
      />
    );
  } else {
    widgetsBody = (
      <>
        <WidgetsTableView
          rows={list.pageSlice.rows}
          sort={{ key: list.query.sort, dir: list.query.dir }}
          onSortChange={(sort, dir) => list.updateQuery({ sort, dir })}
          emptyContent={emptyResultsContent}
          {...rowViewProps}
        />
        <WidgetCardsView
          rows={list.pageSlice.rows}
          emptyContent={emptyResultsContent}
          {...rowViewProps}
        />
        <WidgetPagination
          page={list.pageSlice.page}
          pageCount={list.pageSlice.pageCount}
          total={list.pageSlice.total}
          onPageChange={(page) => list.updateQuery({ page })}
        />
      </>
    );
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
        <Button disabled={atCap} onClick={() => setWizardOpen(true)} aria-label="New widget">
          <span aria-hidden="true" className="md:hidden">
            + New
          </span>
          <span aria-hidden="true" className="hidden md:inline">
            + New Widget
          </span>
        </Button>
      }
    >
      {atCap ? <StatusMessage tone="warning">{capMessage}</StatusMessage> : null}
      {notice ? <StatusMessage tone="success">{notice}</StatusMessage> : null}
      {actionError ? <StatusMessage tone="error">{actionError}</StatusMessage> : null}

      {error ? <StatusMessage tone="error">{error}</StatusMessage> : null}

      {showListChrome ? (
        <WidgetFilterBar
          query={list.query}
          onQueryChange={list.updateQuery}
          onClearAll={list.clearAll}
          resultCount={list.filteredRows.length}
          totalCount={widgets.length}
          hasActiveFilters={list.hasActiveFilters}
        />
      ) : null}

      {widgetsBody}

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
