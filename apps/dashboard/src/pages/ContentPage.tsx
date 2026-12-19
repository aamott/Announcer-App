/**
 * Content hub (`/content`): the cross-widget sweeping surface
 * (`plan:overview-content-refresh`; visual spec: mockup/content-*.html).
 *
 * A unified list of every announcement across all widgets: recently-edited
 * default sort, widget select, canonical status segmented filters (Live /
 * Scheduled / Draft / Ended — never "Unpublished"), debounced search, and
 * per-row role-aware actions. Widget cells carry health markers (verified /
 * not embedded / ⚠ cap restricted). Filters are URL-synced so attention items
 * deep-link (`/content?status=draft`) and views are shareable.
 *
 * Editing stays in the shared `AnnouncementEditorSheet` for now, but editor
 * state is structured (create/edit dialog state + `?edit=<id>` deep links) so
 * a later master-detail editor can replace the sheet without rewriting the
 * list. Role gating hides, never disables, and fails closed; RLS and the API
 * worker remain the authorization boundary.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { isFeedWidgetType, type Announcement } from '@announceit/types';
import {
  Button,
  ConfirmDialog,
  EmptyState,
  FilterChips,
  SearchInput,
  Select,
  Spinner,
  StatusMessage,
} from '@announceit/ui';
import { Page } from '../components/Page.js';
import { useWidgets } from '../widgets/useWidgets.js';
import { useBillingStatus } from '../api/billing.js';
import { useSession } from '../auth/SessionContext.js';
import { useAccountWidgetRoles } from '../auth/WidgetRoleContext.js';
import { useAnnouncements, useAnnouncementActions } from '../content/useAnnouncements.js';
import { usePublishableWidgets } from '../content/usePublishableWidgets.js';
import { AnnouncementEditorSheet } from '../content/AnnouncementEditorSheet.js';
import type { AnnouncementFormValues } from '../content/AnnouncementEditor.js';
import {
  DEFAULT_CONTENT_LIST_QUERY,
  filterContentRows,
  parseContentListQuery,
  statusFilterNoun,
  writeContentListQuery,
  type ContentListQuery,
  type ContentStatusFilter,
} from '../content/contentListModel.js';
import { buildContentRows, type ContentRow } from '../content/contentRows.js';
import { ContentTableView } from '../content/ContentTableView.js';
import { ContentCardsView } from '../content/ContentCardsView.js';

/** Editor intent: create a new item or edit an existing one. */
type DialogState =
  | { readonly mode: 'create' }
  | { readonly mode: 'edit'; readonly announcement: Announcement }
  | null;

const STATUS_CHIP_OPTIONS = [
  { value: 'all', label: 'All' },
  { value: 'live', label: 'Live' },
  { value: 'scheduled', label: 'Scheduled' },
  { value: 'draft', label: 'Draft' },
  { value: 'ended', label: 'Ended' },
];

export function ContentPage() {
  const { user } = useSession();
  const { widgets, loading: widgetsLoading } = useWidgets();
  const { announcements, loading, error, reload } = useAnnouncements();
  const actions = useAnnouncementActions(reload);
  const feedWidgets = useMemo(
    () => widgets.filter((widget) => isFeedWidgetType(widget.type)),
    [widgets],
  );
  const hasExpandableFeeds = feedWidgets.some((widget) => widget.type !== 'announcement');
  const item = hasExpandableFeeds ? 'entry' : 'announcement';
  const items = hasExpandableFeeds ? 'entries' : 'announcements';
  const { publishable, canPublishAnywhere, rolesStatus } = usePublishableWidgets(widgets);
  const accountRoles = useAccountWidgetRoles();

  const [searchParams, setSearchParams] = useSearchParams();
  const query = useMemo(() => parseContentListQuery(searchParams), [searchParams]);

  const [dialog, setDialog] = useState<DialogState>(null);
  const [pendingDelete, setPendingDelete] = useState<ContentRow | null>(null);

  const ownsAnyWidget = Boolean(user) && widgets.some((widget) => widget.ownerId === user?.id);
  // Owner-only billing, fail-open: absent data simply means no cap markers.
  const billing = useBillingStatus(ownsAnyWidget);
  const billableUsageBlocked = Boolean(billing.status?.servingRestriction.billableUsageBlocked);

  const updateQuery = useCallback(
    (patch: Partial<ContentListQuery>) => {
      setSearchParams((prev) => {
        const merged = { ...parseContentListQuery(prev), ...patch };
        return writeContentListQuery(prev, merged);
      });
    },
    [setSearchParams],
  );

  const clearFilters = useCallback(() => {
    setSearchParams((prev) => writeContentListQuery(prev, DEFAULT_CONTENT_LIST_QUERY));
  }, [setSearchParams]);

  const rows = useMemo(
    () =>
      buildContentRows({
        announcements,
        widgets,
        roles: accountRoles.roles,
        billableUsageBlocked,
      }),
    [announcements, widgets, accountRoles.roles, billableUsageBlocked],
  );

  const rowById = useMemo(() => {
    const map = new Map(rows.map((row) => [row.announcement.id, row]));
    return map;
  }, [rows]);

  const visibleRows = useMemo(() => {
    // Single reference instant per derivation so canonical status grouping
    // never straddles a boundary within one pass.
    const filtered = filterContentRows(announcements, query, Date.now());
    const order = new Map(filtered.map((announcement, index) => [announcement.id, index]));
    return rows
      .filter((row) => order.has(row.announcement.id))
      .sort((a, b) => (order.get(a.announcement.id) ?? 0) - (order.get(b.announcement.id) ?? 0));
  }, [announcements, query, rows]);
  // Reference instant for status badge derivation in the views.
  const now = Date.now();

  // Deep links: /content?create=1 opens the create editor once publishability
  // is known; /content?edit=<id> opens the row's editor when the role allows.
  // Both consume their param so closing the editor doesn't reopen it, and
  // unauthorized deep links silently no-op (fail closed).
  useEffect(() => {
    if (rolesStatus !== 'ready') return;
    // Wait for the lists the deep links resolve against: `?edit=` needs the
    // announcement rows and `?create=1` needs the publishable widgets. Without
    // this gate the params were consumed while data was still loading and the
    // deep link silently no-op'ed.
    if (loading || widgetsLoading) return;
    const createParam = searchParams.get('create');
    const editParam = searchParams.get('edit');
    if (createParam !== '1' && !editParam) return;

    if (createParam === '1' && canPublishAnywhere) {
      setDialog({ mode: 'create' });
    }
    if (editParam) {
      const row = rowById.get(editParam);
      if (row?.canEdit) {
        setDialog({ mode: 'edit', announcement: row.announcement });
      }
    }
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete('create');
        next.delete('edit');
        return next;
      },
      { replace: true },
    );
  }, [
    searchParams,
    setSearchParams,
    rolesStatus,
    canPublishAnywhere,
    rowById,
    loading,
    widgetsLoading,
  ]);

  const widgetMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const widget of feedWidgets) map.set(widget.id, widget.name);
    return map;
  }, [feedWidgets]);

  const hasWidgets = feedWidgets.length > 0;
  const widgetOptions = useMemo(
    () => publishable.map(({ id, name, type, config }) => ({ id, name, type, config })),
    [publishable],
  );
  // The URL widget filter is also the creation preselection contract. Only a
  // publishable id may preselect the picker; unknown/denied ids fail closed to
  // the editor's normal first publishable option.
  const initialCreateWidgetId = widgetOptions.some((option) => option.id === query.widget)
    ? query.widget
    : undefined;
  const viewerOnly = rolesStatus === 'ready' && hasWidgets && !canPublishAnywhere;

  function openCreate() {
    actions.clear();
    setDialog({ mode: 'create' });
  }

  function openEditRow(row: ContentRow) {
    actions.clear();
    setDialog({ mode: 'edit', announcement: row.announcement });
  }

  async function handleSubmit(values: AnnouncementFormValues): Promise<boolean> {
    const { widgetId, ...fields } = values;
    const targetId = dialog?.mode === 'edit' ? dialog.announcement.widgetId : widgetId;
    const type = feedWidgets.find((widget) => widget.id === targetId)?.type;
    const actionType =
      type && isFeedWidgetType(type) && type !== 'announcement' ? ([type] as const) : [];
    const ok =
      dialog?.mode === 'edit'
        ? await actions.update(dialog.announcement, fields, ...actionType)
        : await actions.create({ ...fields, widgetId: widgetId ?? '' }, ...actionType);
    if (ok) setDialog(null);
    return ok;
  }

  async function confirmDelete(): Promise<void> {
    if (!pendingDelete) return;
    const ok = await actions.remove(pendingDelete.announcement);
    if (ok) setPendingDelete(null);
  }

  const editing = dialog?.mode === 'edit' ? dialog.announcement : null;
  const editingWidget = feedWidgets.find((widget) => widget.id === editing?.widgetId);
  const editingType = editingWidget?.type;
  const totalCount = announcements.length;
  const widgetCount = feedWidgets.length;

  const viewProps = {
    rows: visibleRows,
    mixedFeeds: hasExpandableFeeds,
    now,
    busy: actions.busy,
    onEdit: openEditRow,
    onRequestDelete: setPendingDelete,
  };

  let contentBody: ReactNode;
  if (loading || widgetsLoading) {
    contentBody = <Spinner label={`Loading ${items}`} />;
  } else if (error) {
    contentBody = <StatusMessage tone="error">{error}</StatusMessage>;
  } else if (!hasWidgets) {
    contentBody = (
      <EmptyState
        title="Content needs somewhere to live."
        description="Announcements are published into widgets. Create your first widget to get started."
        action={
          <div className="flex flex-col items-center gap-2">
            <Link to="/widgets">
              <Button>+ Create a widget</Button>
            </Link>
            <Link to="/" className="text-caption font-semibold text-primary">
              or follow the setup checklist →
            </Link>
          </div>
        }
      />
    );
  } else if (totalCount === 0) {
    contentBody = (
      <section className="mt-2 flex justify-center" aria-label="Empty content state">
        <div
          className="
            flex w-full max-w-copy flex-col items-center rounded-card border border-dashed
            border-border bg-surface px-5 py-10 text-center text-muted
            md:px-8
          "
          role="status"
        >
          <h2 className="m-0 text-title font-semibold text-foreground">No {items} yet</h2>
          <p className="m-0 mt-2 max-w-copy text-body">
            Your widgets are ready — write your first {item} and it will appear here, then publish
            into the widget you choose.
          </p>
          {canPublishAnywhere ? (
            <div className="mt-5">
              <Button onClick={openCreate}>+ Create your first {item}</Button>
            </div>
          ) : null}
          <p className="m-0 mt-4 text-caption">
            {feedWidgets.map((widget) => widget.name).join(', ')}{' '}
            {feedWidgets.length === 1 ? 'is' : 'are'} available as{' '}
            {feedWidgets.length === 1 ? 'a destination' : 'destinations'}.
          </p>
        </div>
      </section>
    );
  } else {
    const entryNoun = totalCount === 1 ? item : items;
    const widgetNoun = widgetCount === 1 ? 'widget' : 'widgets';
    const visibleCountText =
      visibleRows.length === totalCount
        ? `${totalCount} ${entryNoun} across ${widgetCount} ${widgetNoun}`
        : `${visibleRows.length} of ${totalCount} ${items} shown`;
    contentBody = (
      <>
        <section
          className="rounded-card border border-border bg-surface p-3 shadow-card"
          aria-label="Content filters"
        >
          <div className="grid gap-3 lg:grid-cols-content-filters lg:items-center">
            <SearchInput
              label={`Search ${items}`}
              placeholder={`Search ${items}…`}
              value={query.q}
              onValueChange={(value) => updateQuery({ q: value })}
            />
            <Select
              aria-label="Filter by widget"
              value={query.widget}
              onChange={(event) => updateQuery({ widget: event.target.value })}
            >
              <option value="all">All widgets</option>
              {feedWidgets.map((widget) => (
                <option key={widget.id} value={widget.id}>
                  {widget.name}
                </option>
              ))}
            </Select>
            <div className="flex flex-wrap items-center gap-3 lg:justify-end">
              <FilterChips
                label="Status filter"
                value={query.status}
                onValueChange={(value) => updateQuery({ status: value as ContentStatusFilter })}
                options={STATUS_CHIP_OPTIONS}
              />
              <span className="hidden text-micro text-muted xl:inline">
                Sorted by recently edited
              </span>
            </div>
          </div>
        </section>

        {visibleRows.length === 0 ? (
          <section
            className="
              mt-5 rounded-card border border-border bg-surface px-5 py-7 text-center shadow-card
            "
            aria-label="No filtered results"
          >
            <div className="mx-auto flex max-w-copy flex-col items-center">
              <span
                className="
                  flex size-10 items-center justify-center rounded-full border border-border
                  bg-canvas text-body font-bold text-info
                "
              >
                i
              </span>
              <h2 className="m-0 mt-3 text-title font-semibold text-foreground">
                No {statusFilterNoun(query.status)} match these filters.
              </h2>
              <p className="m-0 mt-1 text-body text-muted">
                {filterDescription(query, widgetMap, totalCount, items)}
              </p>
              <div className="mt-4">
                <Button variant="secondary" onClick={clearFilters}>
                  Clear filters
                </Button>
              </div>
            </div>
          </section>
        ) : (
          <>
            <div className="mt-5 hidden md:block">
              <ContentTableView
                {...viewProps}
                sortDir={query.dir}
                onSortDirChange={(dir) => updateQuery({ dir })}
              />
            </div>
            <ContentCardsView {...viewProps} />
          </>
        )}

        <div className="mt-3 flex items-center justify-between gap-3 text-caption text-muted">
          <span>{visibleCountText}</span>
          <span className="hidden sm:inline">Row click opens the editor</span>
        </div>
      </>
    );
  }

  return (
    <Page
      title="Content"
      subtitle={`Manage ${items} across all of your widgets.`}
      actions={
        canPublishAnywhere ? (
          <Button onClick={openCreate} className="whitespace-nowrap">
            + New<span className="max-md:hidden">&nbsp;{item}</span>
          </Button>
        ) : null
      }
    >
      {viewerOnly ? (
        <StatusMessage tone="info">
          You have view-only access to your widgets. To publish content, ask a widget owner for an
          announcement manager or editor role — or create your own widget from the Widgets page.
        </StatusMessage>
      ) : null}
      {actions.notice ? <StatusMessage tone="success">{actions.notice}</StatusMessage> : null}
      {!dialog && actions.error ? (
        <StatusMessage tone="error">{actions.error}</StatusMessage>
      ) : null}

      {contentBody}

      <AnnouncementEditorSheet
        isOpen={dialog !== null}
        onClose={() => setDialog(null)}
        onSubmit={handleSubmit}
        busy={actions.busy}
        error={actions.error}
        feedType={editingType && isFeedWidgetType(editingType) ? editingType : undefined}
        previewConfig={editingWidget?.config}
        {...(!editing && hasExpandableFeeds ? { title: 'New entry' } : {})}
        submitLabel={editing ? 'Save changes' : 'Publish announcement'}
        initial={editing}
        widgetOptions={editing ? undefined : widgetOptions}
        initialWidgetId={editing ? undefined : initialCreateWidgetId}
        widgetLabel={editing ? widgetMap.get(editing.widgetId) : undefined}
        announcementId={editing?.id}
        onDelete={
          editing && rowById.get(editing.id)?.canDelete
            ? () => {
                void actions.remove(editing).then((ok) => {
                  if (ok) setDialog(null);
                });
              }
            : undefined
        }
      />

      <ConfirmDialog
        open={pendingDelete !== null}
        title={`Delete “${pendingDelete?.announcement.title ?? ''}”?`}
        description="This cannot be undone."
        confirmLabel={`Delete ${item}`}
        destructive
        loading={actions.busy}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setPendingDelete(null)}
      />
    </Page>
  );
}

/** Composes the empty-results guidance sentence from whichever filters are active. */
function filterDescription(
  query: ContentListQuery,
  widgetMap: ReadonlyMap<string, string>,
  totalCount: number,
  items: string,
): string {
  const parts = [statusFilterNoun(query.status, items)];
  if (query.widget !== 'all') {
    parts.push(`in ${widgetMap.get(query.widget) ?? 'this widget'}`);
  }
  if (query.q.trim()) parts.push(`that match “${query.q.trim()}”`);
  return `You’re viewing ${parts.join(' ')}. Clear the filters to see all ${totalCount} ${items} again.`;
}
