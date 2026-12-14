/**
 * Mobile (<768px) widgets row-cards (`plan:widgets-table`, Approach C).
 *
 * Purpose-built stacked cards — NOT a squished table. Each card surface is a
 * single link to the widget page (one tap target, no nested-interactive
 * conflict); the kebab is the only other control, positioned as a sibling over
 * the card corner rather than nested inside the link. Card anatomy per the
 * approved mockup: line 1 name (two-line clamp) · line 2 status + embed
 * badges · line 3 views + recency — except setup-incomplete cards, where the
 * tappable setup cue displaces the stats line (activation priority).
 *
 * Rows are pre-filtered/pre-sorted by the shared list model; this component is
 * presentation only.
 */
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { Widget, WidgetLifecycleAction } from '@announceit/types';
import type { Role } from '@announceit/types';
import { cn, RelativeTime } from '@announceit/ui';
import { accessSubline, type WidgetRow } from './widgetListModel.js';
import { viewsCellContent, WidgetEmbedBadge, WidgetStatusBadge } from './WidgetRowContent.js';
import { WidgetRowMenu } from './WidgetRowMenu.js';

export interface WidgetCardsViewProps {
  readonly rows: readonly WidgetRow[];
  readonly roleFor: (widget: Widget) => Role | null;
  readonly busyIds: ReadonlySet<string>;
  readonly onClone: (widget: Widget) => void;
  readonly onDelete: (widget: Widget) => void;
  readonly onLifecycle: (widget: Widget, action: WidgetLifecycleAction) => void;
  /** Rendered in place of the list when there is nothing to show. */
  readonly emptyContent?: ReactNode;
}

export function WidgetCardsView({
  rows,
  roleFor,
  busyIds,
  onClone,
  onDelete,
  onLifecycle,
  emptyContent,
}: WidgetCardsViewProps) {
  if (rows.length === 0) {
    return <div className="md:hidden">{emptyContent}</div>;
  }

  return (
    <ul className="flex flex-col gap-2.5 md:hidden">
      {rows.map((row) => (
        <li key={row.widget.id}>
          <div
            className={cn(
              'relative rounded-card border border-border bg-surface p-3.5 shadow-card',
              row.setupIncomplete && 'border-l-2 border-l-warning bg-warning-subtle',
            )}
          >
            <Link
              to={`/widgets/${row.widget.id}`}
              aria-label={row.widget.name}
              className="
                block rounded-control
                focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary
              "
            >
              <div className="flex items-start justify-between gap-2 pr-7">
                <span className="line-clamp-2 text-body font-semibold wrap-break-word text-foreground">
                  {row.widget.name}
                </span>
                <span className="shrink-0 rounded-full bg-canvas px-2 py-0.5 text-micro text-muted">
                  {row.widget.type === 'callout' ? 'Callout' : 'Announcement'}
                </span>
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                <WidgetStatusBadge row={row} />
                <WidgetEmbedBadge row={row} />
              </div>
              {row.setupIncomplete ? (
                <p
                  className="
                    mt-1.5 flex items-center gap-1.5 text-caption font-semibold text-warning
                  "
                >
                  <span aria-hidden="true">◔</span> Setup unfinished —{' '}
                  <span className="underline">Finish setup →</span>
                </p>
              ) : (
                <p className="mt-1.5 text-caption text-muted">
                  {row.views === null ? '' : `${viewsCellContent(row.views)} views · `}updated{' '}
                  <RelativeTime date={row.widget.updatedAt} />
                </p>
              )}
              {renderCardSubline(row, roleFor)}
            </Link>
            <WidgetRowMenu
              row={row}
              role={roleFor(row.widget)}
              busy={busyIds.has(row.widget.id)}
              onClone={onClone}
              onDelete={onDelete}
              onLifecycle={onLifecycle}
              className="absolute top-1.5 right-1.5 z-10"
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Shared-widget access subline (plain-language role only — no owner names yet). */
function renderCardSubline(row: WidgetRow, roleFor: (widget: Widget) => Role | null) {
  if (row.setupIncomplete) {
    return null;
  }
  const subline = accessSubline(roleFor(row.widget));
  if (!subline) {
    return null;
  }
  return <span className="mt-1 block text-micro wrap-break-word text-muted">{subline}</span>;
}
