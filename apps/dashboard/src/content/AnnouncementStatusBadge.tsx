/**
 * Canonical announcement status badge (`plan:overview-content-refresh`).
 *
 * One Badge tone mapping for the four scheduling-aware display groups from
 * `announcementGroups.ts` — the exact same published+window rule the runtime
 * serving filter uses — so Overview, the Content hub, and the widget page all
 * speak one status language: `● Live`, `◐ Scheduled`, `○ Draft`, `■ Ended`.
 * The leading glyph keeps the state non-color-dependent.
 */
import { Badge, type BadgeTone } from '@announceit/ui';
import {
  announcementGroupOf,
  type AnnouncementGroup,
  type GroupableAnnouncement,
} from './announcementGroups.js';

const GROUP_BADGE: Record<AnnouncementGroup, { readonly tone: BadgeTone; readonly label: string }> =
  {
    live: { tone: 'success', label: '● Live' },
    scheduled: { tone: 'info', label: '◐ Scheduled' },
    draft: { tone: 'neutral', label: '○ Draft' },
    ended: { tone: 'neutral', label: '■ Ended' },
  };

export interface AnnouncementStatusBadgeProps {
  readonly announcement: GroupableAnnouncement;
  /** Reference instant; injected by callers so one render never straddles a boundary. */
  readonly now: number;
  readonly className?: string | undefined;
}

export function AnnouncementStatusBadge({
  announcement,
  now,
  className,
}: AnnouncementStatusBadgeProps) {
  const group = announcementGroupOf(announcement, now);
  const badge = GROUP_BADGE[group];
  return (
    <Badge tone={badge.tone} className={className}>
      {badge.label}
    </Badge>
  );
}
