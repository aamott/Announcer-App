/**
 * Widget Content tab (WP-08): manage the announcements belonging to one widget.
 *
 * Reuses the same editor shell (`AnnouncementEditorDialog`), list, and mutation
 * hook as the cross-widget Content hub — the widget context is fixed here, so the
 * editor shows the widget as read-only rather than rendering a picker. CRUD runs
 * through the browser Supabase client; RLS enforces authorization.
 */
import { useState } from 'react';
import { useParams } from 'react-router-dom';
import type { Announcement } from '@announceit/types';
import { Button, EmptyState, Spinner, StatusMessage } from '@announceit/ui';
import { PermissionGate } from '../../auth/PermissionGate.js';
import { useWidget } from '../../widgets/useWidgets.js';
import {
  useAnnouncements,
  useAnnouncementActions,
} from '../../content/useAnnouncements.js';
import { AnnouncementList } from '../../content/AnnouncementList.js';
import { AnnouncementEditorDialog } from '../../content/AnnouncementEditorDialog.js';
import type { AnnouncementFormValues } from '../../content/AnnouncementEditor.js';
import styles from './ContentTab.module.css';

type DialogState =
  | { readonly mode: 'create' }
  | { readonly mode: 'edit'; readonly announcement: Announcement }
  | null;

export function ContentTab() {
  const { widgetId = '' } = useParams();
  const { widget } = useWidget(widgetId);
  const { announcements, loading, error, reload } = useAnnouncements(widgetId);
  const actions = useAnnouncementActions(reload);
  const [dialog, setDialog] = useState<DialogState>(null);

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
            widgetId,
            title: values.title,
            content: values.content,
            published: values.published,
            sortOrder: values.sortOrder,
          });
    if (ok) setDialog(null);
  }

  const editing = dialog?.mode === 'edit' ? dialog.announcement : null;

  return (
    <div className={styles.wrap}>
      <div className={styles.toolbar}>
        <PermissionGate capability="announcement.create">
          <Button onClick={openCreate}>+ New Announcement</Button>
        </PermissionGate>
      </div>

      {actions.notice ? <StatusMessage tone="success">{actions.notice}</StatusMessage> : null}
      {!dialog && actions.error ? (
        <StatusMessage tone="error">{actions.error}</StatusMessage>
      ) : null}

      {loading ? (
        <Spinner label="Loading announcements" />
      ) : error ? (
        <StatusMessage tone="error">{error}</StatusMessage>
      ) : announcements.length === 0 ? (
        <EmptyState
          title="No announcements for this widget"
          description="Announcements you publish here are delivered by the embedded widget."
          action={
            <PermissionGate capability="announcement.create">
              <Button onClick={openCreate}>Create your first announcement</Button>
            </PermissionGate>
          }
        />
      ) : (
        <AnnouncementList
          announcements={announcements}
          onEdit={openEdit}
          onDelete={actions.remove}
          busy={actions.busy}
        />
      )}

      <AnnouncementEditorDialog
        isOpen={dialog !== null}
        onClose={() => setDialog(null)}
        onSubmit={handleSubmit}
        busy={actions.busy}
        error={actions.error}
        submitLabel={editing ? 'Save changes' : 'Publish announcement'}
        widgetLabel={widget?.name}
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
      />
    </div>
  );
}
