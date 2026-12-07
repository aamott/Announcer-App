/**
 * "Recently edited" panel for the established-account Overview (visual spec:
 * mockup/overview-established.html). The five most recently touched
 * announcements across all widgets — the fastest route back to work — each
 * deep-linking into the Content hub's editor state. Presentational.
 */
import { Link } from 'react-router-dom';
import type { Announcement } from '@announceit/types';
import { RelativeTime } from '@announceit/ui';
import { AnnouncementStatusBadge } from '../content/AnnouncementStatusBadge.js';

export interface RecentlyEditedPanelProps {
  /** Pre-sorted (updatedAt desc), pre-capped announcements. */
  readonly announcements: readonly Announcement[];
  readonly widgetNameOf: (widgetId: string) => string | undefined;
  /** Reference instant shared across this render's status badges. */
  readonly now: number;
}

export function RecentlyEditedPanel({
  announcements,
  widgetNameOf,
  now,
}: RecentlyEditedPanelProps) {
  return (
    <div className="overflow-hidden rounded-card border border-border bg-surface shadow-card">
      <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
        <div>
          <h2 className="m-0 text-title font-semibold text-foreground">Recently edited</h2>
          <p className="m-0 mt-0.5 text-caption text-muted">
            Return to the work you touched most recently.
          </p>
        </div>
        <Link to="/content" className="shrink-0 text-caption font-semibold text-primary">
          All content →
        </Link>
      </div>
      {announcements.length === 0 ? (
        <p className="m-0 px-4 py-6 text-caption text-muted">
          Nothing edited yet — published announcements and drafts across your widgets appear here.
        </p>
      ) : (
        <div className="divide-y divide-border">
          {announcements.map((announcement) => (
            <Link
              key={announcement.id}
              to={`/content?edit=${announcement.id}`}
              className="
                block px-4 py-3 transition-feedback
                hover:bg-canvas
                focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary
              "
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="m-0 truncate text-body font-semibold text-foreground">
                    {announcement.title}
                  </p>
                  <p className="m-0 mt-0.5 truncate text-caption text-muted">
                    {widgetNameOf(announcement.widgetId) ?? 'Unknown widget'}
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <AnnouncementStatusBadge announcement={announcement} now={now} />
                  <RelativeTime date={announcement.updatedAt} className="text-micro text-muted" />
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
