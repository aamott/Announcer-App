import type { ReactNode } from 'react';
import { cn } from '../utils/cn.js';

export type SortDirection = 'ascending' | 'descending';

/** Controlled sort state for a Table. The consumer owns ordering the rows. */
export interface TableSortState {
  readonly columnId: string;
  readonly direction: SortDirection;
}

/**
 * Column definition for `Table`. `className` is applied to BOTH the `<th>` and
 * every `<td>` of the column — use it for responsive hiding
 * (e.g. `hidden lg:table-cell`) and width constraints.
 */
export interface TableColumn<T> {
  /** Stable column id; used as the sort key and React key. */
  readonly id: string;
  /** Visible header label (plain text for static columns). */
  readonly header: ReactNode;
  /** Renders the body cell for a row. */
  readonly cell: (row: T) => ReactNode;
  /** Right-aligns header and cells with tabular numerals — use for counts/amounts. */
  readonly numeric?: boolean;
  /**
   * Renders the header as a sortable button. Sorting itself is controlled:
   * the table never reorders rows, it reports the desired state through
   * `onSortChange` and reflects the `sort` prop on `aria-sort`.
   */
  readonly sortable?: boolean;
  readonly className?: string;
}

export interface TableProps<T> {
  readonly columns: ReadonlyArray<TableColumn<T>>;
  readonly rows: ReadonlyArray<T>;
  /** Stable React key for each row. */
  readonly rowKey: (row: T, index: number) => string;
  /**
   * Table caption describing the data (rendered in a real `<caption>`).
   * Visually hidden by default because surrounding page copy usually
   * introduces the table; pass `hideCaption={false}` to show it.
   */
  readonly caption?: ReactNode;
  readonly hideCaption?: boolean;
  /** Controlled sort state; the sorted column's `<th>` carries `aria-sort`. */
  readonly sort?: TableSortState | undefined;
  /**
   * Sort callback. Activating a sortable header starts `ascending`; activating
   * the already-sorted column toggles direction. There is no "unsorted" step —
   * tables always have a meaningful default order.
   */
  readonly onSortChange?: (next: TableSortState) => void;
  /**
   * Row-action slot. When provided, a trailing non-sortable column is added
   * whose header is visually hidden (menus/buttons label themselves).
   */
  readonly rowActions?: (row: T) => ReactNode;
  /** Accessible name of the actions column header. Defaults to "Row actions". */
  readonly actionsLabel?: string;
  /**
   * Per-row class hook for row-level state styling (e.g. a warning-tinted
   * pinned row). Merged after the default `hover:bg-canvas`, so consumers
   * control hover behavior for stateful rows by including their own
   * `hover:` classes (tailwind-merge drops the default when they do).
   */
  readonly rowClassName?: (row: T) => string | undefined;
  /**
   * Optional row activation (e.g. open an editor). Fires only when the click
   * did not originate inside an interactive element (button/link/input/menu),
   * so row-level menus and links keep working. Keyboard users are expected to
   * have an equivalent explicit control (e.g. an Edit menu item) — rows are
   * not themselves focusable.
   */
  readonly onRowClick?: ((row: T) => void) | undefined;
  /** Composition slot rendered as a single full-width row when `rows` is empty. */
  readonly emptyContent?: ReactNode;
  /** When true, the body renders `loadingContent` instead of rows. */
  readonly loading?: boolean;
  /** Composition slot rendered as a single full-width row while `loading`. */
  readonly loadingContent?: ReactNode;
  readonly className?: string;
}

const sortableIconPath = 'M7 8l3-3 3 3M7 12l3 3 3-3';
const ascendingIconPath = 'M10 4v12M5.5 9.5 10 4l4.5 5.5';
const descendingIconPath = 'M10 16V4M5.5 10.5 10 16l4.5-5.5';

function SortIcon({ direction }: { readonly direction: SortDirection | undefined }) {
  let path = sortableIconPath;
  if (direction === 'ascending') {
    path = ascendingIconPath;
  } else if (direction === 'descending') {
    path = descendingIconPath;
  }
  return (
    <svg
      className={cn('size-3.5', direction ? 'text-primary' : 'opacity-40')}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={path} />
    </svg>
  );
}

/**
 * Semantic, controlled data table.
 *
 * - Real `<table>` markup: `<th scope="col">` headers, optional `<caption>`,
 *   and `aria-sort` on the sorted column's `<th>` (never on the button).
 * - Sortable headers are real `<button type="button">` elements inside the
 *   `<th>`, so they are keyboard-focusable and announce as actions. Sorting is
 *   controlled — pass `sort`/`onSortChange` and order `rows` yourself
 *   (typically URL-synced).
 * - Compose empty/loading bodies through `emptyContent`/`loadingContent`;
 *   they span all columns in a single row while the header row stays visible.
 * - Renders the bare `<table>`: wrap it in your own scroll container or card
 *   chrome. Beware `overflow-x-auto` wrappers clip absolutely-positioned row
 *   menus — prefer clipping-safe layouts at widths where menus can open.
 *
 * @example
 * ```tsx
 * <Table
 *   caption="Widgets"
 *   columns={[
 *     { id: 'name', header: 'Name', sortable: true, cell: (w) => w.name },
 *     { id: 'views', header: 'Views', numeric: true, sortable: true, cell: (w) => w.views },
 *   ]}
 *   rows={widgets}
 *   rowKey={(w) => w.id}
 *   sort={sort}
 *   onSortChange={setSort}
 *   rowActions={(w) => <DropdownMenu widget={w} />}
 *   emptyContent={<EmptyState title="No widgets yet" />}
 * />
 * ```
 */
export function Table<T>({
  columns,
  rows,
  rowKey,
  caption,
  hideCaption = true,
  sort,
  onSortChange,
  rowActions,
  actionsLabel = 'Row actions',
  rowClassName,
  onRowClick,
  emptyContent,
  loading = false,
  loadingContent,
  className,
}: TableProps<T>) {
  const columnCount = columns.length + (rowActions ? 1 : 0);

  const handleSortClick = (column: TableColumn<T>) => {
    if (!onSortChange) {
      return;
    }
    if (sort?.columnId === column.id) {
      onSortChange({
        columnId: column.id,
        direction: sort.direction === 'ascending' ? 'descending' : 'ascending',
      });
    } else {
      onSortChange({ columnId: column.id, direction: 'ascending' });
    }
  };

  const bodyContent = (() => {
    if (loading) {
      return (
        <tr>
          <td colSpan={columnCount} className="px-4 py-6">
            {loadingContent}
          </td>
        </tr>
      );
    }
    if (rows.length === 0) {
      if (!emptyContent) {
        return null;
      }
      return (
        <tr>
          <td colSpan={columnCount} className="px-4 py-6">
            {emptyContent}
          </td>
        </tr>
      );
    }
    return rows.map((row, index) => (
      <tr
        key={rowKey(row, index)}
        className={cn(
          'transition-feedback hover:bg-canvas',
          onRowClick && 'cursor-pointer',
          rowClassName?.(row),
        )}
        onClick={
          onRowClick
            ? (event) => {
                if (
                  event.target instanceof HTMLElement &&
                  event.target.closest('button, a, input, select, textarea, [role="menu"]')
                ) {
                  return;
                }
                onRowClick(row);
              }
            : undefined
        }
      >
        {columns.map((column) => (
          <td
            key={column.id}
            className={cn('p-3', column.numeric && 'text-right tabular-nums', column.className)}
          >
            {column.cell(row)}
          </td>
        ))}
        {rowActions ? <td className="p-3">{rowActions(row)}</td> : null}
      </tr>
    ));
  })();

  return (
    <table className={cn('w-full border-collapse text-left text-body', className)}>
      {caption ? <caption className={cn(hideCaption && 'sr-only')}>{caption}</caption> : null}
      <thead>
        <tr className="border-b border-border">
          {columns.map((column) => {
            const sorted = sort?.columnId === column.id ? sort.direction : undefined;
            return (
              <th
                key={column.id}
                scope="col"
                aria-sort={sorted}
                className={cn(
                  'px-3 py-2.5 text-micro font-semibold tracking-wider text-muted uppercase',
                  column.numeric && 'text-right',
                  column.className,
                )}
              >
                {column.sortable ? (
                  <button
                    type="button"
                    className={cn(
                      `
                        inline-flex cursor-pointer items-center gap-1 tracking-wider
                        whitespace-nowrap uppercase transition-feedback
                        hover:text-foreground
                        focus-visible:outline-2 focus-visible:outline-offset-1
                        focus-visible:outline-primary
                      `,
                      column.numeric && 'flex-row-reverse',
                    )}
                    onClick={() => handleSortClick(column)}
                  >
                    {column.header}
                    <SortIcon direction={sorted} />
                    <span className="sr-only">
                      {sorted ? ` (sorted ${sorted})` : ' (not sorted)'}
                    </span>
                  </button>
                ) : (
                  column.header
                )}
              </th>
            );
          })}
          {rowActions ? (
            <th scope="col" className="w-12 px-3 py-2.5">
              <span className="sr-only">{actionsLabel}</span>
            </th>
          ) : null}
        </tr>
      </thead>
      <tbody className="divide-y divide-border">{bodyContent}</tbody>
    </table>
  );
}
