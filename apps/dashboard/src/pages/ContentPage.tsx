/**
 * Content hub (WP-08): the primary Phase 1 workspace. A centralized,
 * cross-widget announcement management view with filter-by-widget (and
 * published-state) plus role-gated create / edit / delete.
 *
 * Announcement CRUD goes through the browser Supabase client (see
 * `announcementsApi`); RLS enforces authorization. Role gating here is UX only.
 * The create + filter structure is generic so future widget content types reuse
 * it. There are intentionally no drafts/scheduling controls (out of Phase 1).
 */
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type { Announcement } from '@announceit/types';
import { Button, EmptyState, Spinner, StatusMessage } from '@announceit/ui';
import { PermissionGate } from '../auth/PermissionGate.js';
import { Page } from '../components/Page.js';
import { useWidgets } from '../widgets/useWidgets.js';
import { useAnnouncements, useAnnouncementActions } from '../content/useAnnouncements.js';
import { AnnouncementList } from '../content/AnnouncementList.js';
import { AnnouncementEditorDialog } from '../content/AnnouncementEditorDialog.js';
import type { AnnouncementFormValues } from '../content/AnnouncementEditor.js';
import styles from './ContentPage.module.css';

/** Published-state filter options. */
type PublishedFilter = 'all' | 'published' | 'unpublished';

/** Open-dialog intent: create a new item or edit an existing one. */
type DialogState =
  | { readonly mode: 'create' }
  | { readonly mode: 'edit'; readonly announcement: Announcement }
  | null;

export function ContentPage() {
  const { widgets, loading: widgetsLoading } = useWidgets();
  const { announcements, loading, error, reload } = useAnnouncements();
  const actions = useAnnouncementActions(reload);

  const [widgetFilter, setWidgetFilter] = useState('all');
  const [publishedFilter, setPublishedFilter] = useState<PublishedFilter>('all');
  const [dialog, setDialog] = useState<DialogState>(null);
  const [searchParams, setSearchParams] = useSearchParams();

  // Deep-link support: /content?create=1 opens the create dialog once, then
  // consumes the param so closing the dialog doesn't reopen it on re-renders.
  useEffect(() => {
    if (searchParams.get('create') === '1') {
      setDialog({ mode: 'create' });
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.delete('create');
          return next;
        },
        { replace: true },
      );
    }
  }, [searchParams, setSearchParams]);

  // widgetId -> display name + link into the owning widget's Content tab.
  const widgetMap = useMemo(() => {
    const map = new Map<string, { name: string; href: string }>();
    for (const w of widgets) {
      map.set(w.id, { name: w.name, href: `/widgets/${w.id}/content` });
    }
    return map;
  }, [widgets]);

  const filtered = useMemo(
    () =>
      announcements.filter((a) => {
        if (widgetFilter !== 'all' && a.widgetId !== widgetFilter) return false;
        if (publishedFilter === 'published' && !a.published) return false;
        if (publishedFilter === 'unpublished' && a.published) return false;
        return true;
      }),
    [announcements, widgetFilter, publishedFilter],
  );

  const hasWidgets = widgets.length > 0;
  const widgetOptions = useMemo(() => widgets.map((w) => ({ id: w.id, name: w.name })), [widgets]);

  function openCreate() {
    actions.clear();
    setDialog({ mode: 'create' });
  }

  function openEdit(announcement: Announcement) {
    actions.clear();
    setDialog({ mode: 'edit', announcement });
  }

  async function handleSubmit(values: AnnouncementFormValues): Promise<void> {
    const ok =
      dialog?.mode === 'edit'
        ? await actions.update(dialog.announcement.id, {
            title: values.title,
            content: values.content,
            published: values.published,
            sortOrder: values.sortOrder,
          })
        : await actions.create({
            // The create dialog always renders the widget picker, so widgetId is set.
            widgetId: values.widgetId ?? '',
            title: values.title,
            content: values.content,
            published: values.published,
            sortOrder: values.sortOrder,
          });
    if (ok) setDialog(null);
  }

  const editing = dialog?.mode === 'edit' ? dialog.announcement : null;

  return (
    <Page
      title="Content"
      subtitle="Manage announcements across all of your widgets."
      actions={
        <PermissionGate capability="announcement.create">
          <Button disabled={!hasWidgets} onClick={openCreate}>
            + Create Content
          </Button>
        </PermissionGate>
      }
    >
      {actions.notice ? <StatusMessage tone="success">{actions.notice}</StatusMessage> : null}
      {/* Mutation errors not tied to the dialog (e.g. a failed delete). */}
      {!dialog && actions.error ? (
        <StatusMessage tone="error">{actions.error}</StatusMessage>
      ) : null}

      {hasWidgets ? (
        <div className={styles.filters} role="group" aria-label="Filters">
          <label className={styles.filter}>
            <span>Widget</span>
            <select
              className={styles.select}
              value={widgetFilter}
              onChange={(e) => setWidgetFilter(e.target.value)}
            >
              <option value="all">All widgets</option>
              {widgets.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </label>

          <label className={styles.filter}>
            <span>Status</span>
            <select
              className={styles.select}
              value={publishedFilter}
              onChange={(e) => setPublishedFilter(e.target.value as PublishedFilter)}
            >
              <option value="all">All</option>
              <option value="published">Published</option>
              <option value="unpublished">Unpublished</option>
            </select>
          </label>
        </div>
      ) : null}

      {loading || widgetsLoading ? (
        <Spinner label="Loading announcements" />
      ) : error ? (
        <StatusMessage tone="error">{error}</StatusMessage>
      ) : !hasWidgets ? (
        <EmptyState
          title="No widgets yet"
          description="Create an announcement widget first, then publish announcements to it."
          action={
            <Link to="/widgets" className={styles.widgetsLink}>
              <Button variant="secondary">Go to Widgets</Button>
            </Link>
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No announcements yet"
          description="Select a widget and publish your first announcement."
          action={
            <PermissionGate capability="announcement.create">
              <Button onClick={openCreate}>Create your first announcement</Button>
            </PermissionGate>
          }
        />
      ) : (
        <AnnouncementList
          announcements={filtered}
          onEdit={openEdit}
          onDelete={actions.remove}
          busy={actions.busy}
          widgetInfo={(id) => widgetMap.get(id)}
        />
      )}

      <AnnouncementEditorDialog
        isOpen={dialog !== null}
        onClose={() => setDialog(null)}
        onSubmit={handleSubmit}
        busy={actions.busy}
        error={actions.error}
        submitLabel={editing ? 'Save changes' : 'Publish announcement'}
        initial={
          editing
            ? {
                title: editing.title,
                content: editing.content,
                published: editing.published,
                sortOrder: editing.sortOrder,
                widgetId: editing.widgetId,
              }
            : null
        }
        // Create renders a picker; edit shows the (fixed) owning widget as context.
        widgetOptions={editing ? undefined : widgetOptions}
        widgetLabel={editing ? widgetMap.get(editing.widgetId)?.name : undefined}
      />
    </Page>
  );
}
