/**
 * A single announcement row/card (WP-08), shared by the Content hub and the
 * widget-detail Content tab.
 *
 * Presentational: it receives the announcement plus action callbacks. Edit and
 * Delete are role-gated via {@link PermissionGate} (UX only — RLS is the real
 * guard). In the hub, an optional widget name + link let the user jump into the
 * owning widget. Delete uses the shared two-step {@link ConfirmButton}.
 */
import { Link } from 'react-router-dom';
import type { Announcement } from '@announceit/types';
import { Button } from '@announceit/ui';
import { PermissionGate } from '../auth/PermissionGate.js';
import { ConfirmButton } from '../components/ConfirmButton.js';
import styles from './AnnouncementCard.module.css';

export interface AnnouncementCardProps {
  readonly announcement: Announcement;
  /** Owning widget name; shown in the cross-widget hub. */
  readonly widgetName?: string | undefined;
  /** Link into the owning widget's Content tab; shown in the hub. */
  readonly widgetHref?: string | undefined;
  readonly onEdit: (announcement: Announcement) => void;
  readonly onDelete: (announcement: Announcement) => void;
  readonly busy?: boolean;
}

export function AnnouncementCard({
  announcement,
  widgetName,
  widgetHref,
  onEdit,
  onDelete,
  busy = false,
}: AnnouncementCardProps) {
  return (
    <article className={styles.card} aria-label={announcement.title}>
      <div className={styles.head}>
        <h3 className={styles.title}>{announcement.title}</h3>
        <span
          className={announcement.published ? styles.badgePublished : styles.badgeUnpublished}
        >
          {announcement.published ? 'Published' : 'Unpublished'}
        </span>
      </div>

      <p className={styles.content}>{announcement.content}</p>

      <div className={styles.meta}>
        {widgetName ? (
          widgetHref ? (
            <Link to={widgetHref} className={styles.widgetLink}>
              {widgetName}
            </Link>
          ) : (
            <span className={styles.widgetName}>{widgetName}</span>
          )
        ) : null}
        <span className={styles.order}>Order: {announcement.sortOrder}</span>
      </div>

      <div className={styles.actions}>
        <PermissionGate capability="announcement.edit">
          <Button variant="secondary" disabled={busy} onClick={() => onEdit(announcement)}>
            Edit
          </Button>
        </PermissionGate>
        <PermissionGate capability="announcement.delete">
          <ConfirmButton
            label="Delete"
            question={`Delete “${announcement.title}”? This cannot be undone.`}
            confirmLabel="Delete announcement"
            disabled={busy}
            onConfirm={() => onDelete(announcement)}
          />
        </PermissionGate>
      </div>
    </article>
  );
}
