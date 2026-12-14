/**
 * Desktop (≥768px) widgets table (`plan:widgets-table`, Approach C).
 *
 * A real `<table>` through the shared `Table` primitive: sortable headers with
 * `aria-sort`, the row click target is the Name link only (never the whole
 * row), and empty/loading bodies compose through the primitive's slots. The
 * column set is curated per width — Name/Status/Embed/actions at tablet,
 * +Views/Updated at ≥1024, +Created at ≥1440 (`wide` breakpoint) — so no
 * horizontal scroll wrapper is needed; a wrapper would clip the open row menu.
 *
 * Rows are pre-filtered/pre-sorted by the shared list model; this component is
 * presentation only.
 */
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { Widget, WidgetLifecycleAction } from '@announceit/types';
import type { Role } from '@announceit/types';
import { RelativeTime, Table } from '@announceit/ui';
import type { TableColumn, TableSortState } from '@announceit/ui';
import {
  accessSubline,
  type WidgetRow,
  type WidgetSortDir,
  type WidgetSortKey,
} from './widgetListModel.js';
import {
  formatCreatedDate,
  SetupIncompleteCue,
  viewsCellContent,
  WidgetEmbedBadge,
  WidgetStatusBadge,
} from './WidgetRowContent.js';
import { WidgetRowMenu } from './WidgetRowMenu.js';

export interface WidgetsTableViewProps {
  readonly rows: readonly WidgetRow[];
  readonly sort: { readonly key: WidgetSortKey; readonly dir: WidgetSortDir };
  readonly onSortChange: (key: WidgetSortKey, dir: WidgetSortDir) => void;
  readonly roleFor: (widget: Widget) => Role | null;
  readonly busyIds: ReadonlySet<string>;
  readonly onClone: (widget: Widget) => void;
  readonly onDelete: (widget: Widget) => void;
  readonly onLifecycle: (widget: Widget, action: WidgetLifecycleAction) => void;
  readonly loading?: boolean;
  readonly loadingContent?: ReactNode;
  readonly emptyContent?: ReactNode;
}

export function WidgetsTableView({
  rows,
  sort,
  onSortChange,
  roleFor,
  busyIds,
  onClone,
  onDelete,
  onLifecycle,
  loading = false,
  loadingContent,
  emptyContent,
}: WidgetsTableViewProps) {
  const columns: ReadonlyArray<TableColumn<WidgetRow>> = [
    {
      id: 'name',
      header: 'Name',
      sortable: true,
      cell: (row) => (
        <>
          <div className="flex items-center gap-2">
            <Link
              to={`/widgets/${row.widget.id}`}
              title={row.widget.name}
              className="
                block max-w-64 truncate font-semibold text-primary
                hover:underline
                focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary
                xl:max-w-80
              "
            >
              {row.widget.name}
            </Link>
            <span className="shrink-0 rounded-full bg-canvas px-2 py-0.5 text-micro text-muted">
              {row.widget.type === 'callout' ? 'Callout' : 'Announcement'}
            </span>
          </div>
          {row.setupIncomplete ? <SetupIncompleteCue /> : null}
          {renderSubline(row, roleFor)}
        </>
      ),
    },
    {
      id: 'status',
      header: 'Status',
      sortable: true,
      cell: (row) => <WidgetStatusBadge row={row} />,
    },
    {
      id: 'embed',
      header: 'Embed',
      sortable: true,
      cell: (row) => <WidgetEmbedBadge row={row} />,
    },
    {
      id: 'views',
      header: 'Views (mo)',
      numeric: true,
      sortable: true,
      className: 'hidden lg:table-cell',
      cell: (row) => (
        <span className={row.views === null ? 'text-muted' : undefined}>
          {viewsCellContent(row.views)}
        </span>
      ),
    },
    {
      id: 'created',
      header: 'Created',
      sortable: true,
      className: 'hidden wide:table-cell',
      cell: (row) => <span className="text-muted">{formatCreatedDate(row.widget.createdAt)}</span>,
    },
    {
      id: 'updated',
      header: 'Updated',
      sortable: true,
      className: 'hidden lg:table-cell',
      cell: (row) => <RelativeTime date={row.widget.updatedAt} className="text-muted" />,
    },
  ];

  return (
    <div className="hidden rounded-card border border-border bg-surface shadow-card md:block">
      <Table<WidgetRow>
        caption="Widgets"
        columns={columns}
        rows={rows}
        rowKey={(row) => row.widget.id}
        sort={{
          columnId: sort.key,
          direction: sort.dir === 'asc' ? 'ascending' : 'descending',
        }}
        onSortChange={(next: TableSortState) =>
          onSortChange(
            next.columnId as WidgetSortKey,
            next.direction === 'ascending' ? 'asc' : 'desc',
          )
        }
        // Pinned setup-incomplete rows: warning tint (dark-mode safe token) plus
        // a 2px left accent. The hover class is re-specified so hovering never
        // washes the tint back to canvas (tailwind-merge drops the default).
        rowClassName={(row) =>
          row.setupIncomplete
            ? 'border-l-2 border-l-warning bg-warning-subtle hover:bg-warning-subtle'
            : undefined
        }
        rowActions={(row) => (
          <WidgetRowMenu
            row={row}
            role={roleFor(row.widget)}
            busy={busyIds.has(row.widget.id)}
            onClone={onClone}
            onDelete={onDelete}
            onLifecycle={onLifecycle}
          />
        )}
        loading={loading}
        {...(loadingContent ? { loadingContent } : {})}
        {...(emptyContent ? { emptyContent } : {})}
      />
    </div>
  );
}

/** Owner/access subline — plain-language role only until collaboration-inbox lands owner names. */
function renderSubline(row: WidgetRow, roleFor: (widget: Widget) => Role | null) {
  const subline = accessSubline(roleFor(row.widget));
  if (!subline || row.setupIncomplete) {
    // The setup cue owns the subline slot on pinned rows (activation priority).
    return null;
  }
  return <span className="mt-0.5 block text-micro text-muted">{subline}</span>;
}
