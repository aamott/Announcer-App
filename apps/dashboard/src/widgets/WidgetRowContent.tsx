/**
 * Shared cell/line content for one widgets-list row (`plan:widgets-table`).
 * The desktop table cells and the mobile card lines render the same badges and
 * cues from here so the two presentations can never drift apart.
 */
import type { ReactNode } from 'react';
import { Badge } from '@announceit/ui';
import { embedBadgeCopy, statusBadgeCopy, type WidgetRow } from './widgetListModel.js';

/** Canonical lifecycle badge: ● Live / ○ Draft / Archived (uniform scanline). */
export function WidgetStatusBadge({ row }: { readonly row: WidgetRow }) {
  const copy = statusBadgeCopy(row.widget.status);
  return (
    <Badge tone={copy.tone} className="whitespace-nowrap">
      {copy.label}
    </Badge>
  );
}

/** Factual embed-serve badge: ✓ Verified / ⚠ Not serving, with evidence in the title. */
export function WidgetEmbedBadge({ row }: { readonly row: WidgetRow }) {
  const copy = embedBadgeCopy(row.widget, row.embedVerified);
  return (
    <Badge tone={copy.tone} className="whitespace-nowrap" title={copy.title}>
      {copy.label}
    </Badge>
  );
}

/**
 * Setup-incomplete cue rendered under the widget name. Activation-critical:
 * paired with the pinned/tinted row treatment and the leading Finish setup
 * kebab item.
 */
export function SetupIncompleteCue({ children }: { readonly children?: ReactNode }) {
  return (
    <span className="mt-0.5 flex items-center gap-1.5 text-micro font-semibold text-warning">
      <span aria-hidden="true">◔</span> {children ?? 'Setup unfinished — finish setup to go live'}
    </span>
  );
}

/** Monthly views cell content: a tabular count, or `–` while the rollup is unknown. */
export function viewsCellContent(views: number | null): string {
  return views === null ? '–' : views.toLocaleString();
}

/** Compact absolute date for the Created column ("Apr 18"). */
export function formatCreatedDate(iso: string): string {
  return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(
    new Date(iso),
  );
}
