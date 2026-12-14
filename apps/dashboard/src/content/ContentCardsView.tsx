/**
 * Phone (<768px) stacked row-cards for the cross-widget Content hub (visual
 * spec: mockup/content-mobile.html). Same row model as the desktop table —
 * title, owning widget, canonical status badge, edited time, and the same
 * role-aware kebab. The title itself is the edit affordance when the row is
 * editable; rows never become nested-interactive clickable cards.
 */
import { RelativeTime } from '@announceit/ui';
import { AnnouncementStatusBadge } from './AnnouncementStatusBadge.js';
import { ContentRowMenu } from './ContentRowMenu.js';
import type { ContentViewProps } from './ContentTableView.js';

export function ContentCardsView({
  rows,
  mixedFeeds,
  now,
  busy,
  onEdit,
  onRequestDelete,
}: ContentViewProps) {
  return (
    <section
      className="
        mt-5 overflow-hidden rounded-card border border-border bg-surface shadow-card
        md:hidden
      "
      aria-label={mixedFeeds ? 'Entry list' : 'Announcement list'}
    >
      <div className="divide-y divide-border">
        {rows.map((row) => (
          <article key={row.announcement.id} className="px-4 py-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                {row.canEdit ? (
                  <button
                    type="button"
                    onClick={() => onEdit(row)}
                    className="
                      cursor-pointer rounded-control text-left text-body font-semibold
                      text-foreground transition-feedback
                      hover:text-primary
                      focus-visible:outline-2 focus-visible:outline-offset-1
                      focus-visible:outline-primary
                    "
                  >
                    {row.announcement.title}
                  </button>
                ) : (
                  <h3 className="m-0 text-body font-semibold text-foreground">
                    {row.announcement.title}
                  </h3>
                )}
                <p className="m-0 mt-0.5 truncate text-caption text-muted">{row.widgetName}</p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <AnnouncementStatusBadge announcement={row.announcement} now={now} />
                  <span className="text-micro text-muted">
                    edited <RelativeTime date={row.announcement.updatedAt} />
                  </span>
                </div>
              </div>
              <ContentRowMenu
                row={row}
                busy={busy}
                onEdit={onEdit}
                onRequestDelete={onRequestDelete}
                className="shrink-0"
              />
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
