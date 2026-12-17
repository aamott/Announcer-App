/**
 * Desktop (≥768px) table for the cross-widget Content hub (visual spec:
 * mockup/content-desktop.html). Real `<table>` through the shared `Table`
 * primitive: sortable Edited column (descending default — recently edited is
 * the management re-entry query), per-row role-aware kebab, widget-health
 * markers, and row-click-to-edit for rows the viewer may edit. Presentation
 * only — filtering/sorting happen upstream in `contentListModel`.
 */
import { Link } from 'react-router-dom';
import { RelativeTime, Table, cn, type TableColumn } from '@announceit/ui';
import { AnnouncementStatusBadge } from './AnnouncementStatusBadge.js';
import { WIDGET_HEALTH_LABELS, type ContentRow } from './contentRows.js';
import { ContentRowMenu } from './ContentRowMenu.js';

export interface ContentViewProps {
  readonly rows: readonly ContentRow[];
  readonly mixedFeeds?: boolean;
  readonly now: number;
  readonly busy: boolean;
  readonly onEdit: (row: ContentRow) => void;
  readonly onRequestDelete: (row: ContentRow) => void;
}

export interface ContentTableViewProps extends ContentViewProps {
  readonly sortDir: 'asc' | 'desc';
  readonly onSortDirChange: (dir: 'asc' | 'desc') => void;
}

const healthTone: Record<ContentRow['health'], string> = {
  verified: 'text-muted',
  'not-embedded': 'text-muted',
  'cap-restricted': 'font-semibold text-warning',
  inactive: 'text-muted',
};

export function ContentTableView({
  rows,
  mixedFeeds = false,
  now,
  busy,
  sortDir,
  onSortDirChange,
  onEdit,
  onRequestDelete,
}: ContentTableViewProps) {
  const columns: ReadonlyArray<TableColumn<ContentRow>> = [
    {
      id: 'announcement',
      header: mixedFeeds ? 'Entry' : 'Announcement',
      cell: (row) => (
        <>
          <div className="max-w-80 truncate text-body font-semibold text-foreground xl:max-w-md">
            {row.announcement.title}
          </div>
          <div className="mt-0.5 text-caption text-muted lg:hidden">{row.widgetName}</div>
          <div className="mt-0.5 max-w-md truncate text-caption text-muted">
            {row.announcement.content}
          </div>
        </>
      ),
    },
    {
      id: 'widget',
      header: 'Widget',
      className: 'hidden lg:table-cell lg:w-48',
      cell: (row) => (
        <>
          <Link
            to={`/widgets/${row.widgetId}`}
            className="
              text-caption font-semibold text-primary
              hover:underline
              focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary
            "
          >
            {row.widgetName}
          </Link>
          <div className={cn('mt-0.5 text-micro', healthTone[row.health])}>
            {WIDGET_HEALTH_LABELS[row.health]}
          </div>
        </>
      ),
    },
    {
      id: 'status',
      header: 'Status',
      className: 'w-24',
      cell: (row) => <AnnouncementStatusBadge announcement={row.announcement} now={now} />,
    },
    {
      id: 'edited',
      header: 'Edited',
      sortable: true,
      className: 'w-24 whitespace-nowrap',
      cell: (row) => (
        <RelativeTime date={row.announcement.updatedAt} className="text-caption text-muted" />
      ),
    },
  ];

  return (
    <div className="hidden rounded-card border border-border bg-surface shadow-card md:block">
      <Table<ContentRow>
        caption={mixedFeeds ? 'Entries across all widgets' : 'Announcements across all widgets'}
        columns={columns}
        rows={rows}
        rowKey={(row) => row.announcement.id}
        sort={{ columnId: 'edited', direction: sortDir === 'asc' ? 'ascending' : 'descending' }}
        onSortChange={(next) => onSortDirChange(next.direction === 'ascending' ? 'asc' : 'desc')}
        onRowClick={(row) => {
          if (row.canEdit) onEdit(row);
        }}
        rowClassName={(row) => (row.canEdit ? undefined : 'cursor-default')}
        rowActions={(row) => (
          <ContentRowMenu row={row} busy={busy} onEdit={onEdit} onRequestDelete={onRequestDelete} />
        )}
      />
    </div>
  );
}
