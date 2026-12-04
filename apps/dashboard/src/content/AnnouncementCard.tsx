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
import { Badge, Button, cardVariants, cn } from '@announceit/ui';
import { PermissionGate } from '../auth/PermissionGate.js';
import { ConfirmButton } from '../components/ConfirmButton.js';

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
    <article className={cn(cardVariants(), 'flex flex-col gap-3')} aria-label={announcement.title}>
      <div className="flex items-start justify-between gap-3">
        <h3 className="text-title">{announcement.title}</h3>
        <Badge tone={announcement.published ? 'success' : 'neutral'} className="shrink-0">
          {announcement.published ? 'Published' : 'Unpublished'}
        </Badge>
      </div>

      {/* Clamp long bodies so the management list stays scannable. */}
      <p className="line-clamp-3 whitespace-pre-wrap text-foreground">{announcement.content}</p>

      <div className="flex flex-wrap items-center gap-3 text-caption text-muted">
        {widgetName ? (
          widgetHref ? (
            <Link to={widgetHref} className="text-primary hover:underline">
              {widgetName}
            </Link>
          ) : (
            <span>{widgetName}</span>
          )
        ) : null}
        <span>Order: {announcement.sortOrder}</span>
      </div>

      <div className="flex flex-wrap gap-3">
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
