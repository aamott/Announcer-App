import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Table } from './components/Table.js';
import type { TableColumn, TableSortState } from './components/Table.js';

interface Widget {
  readonly id: string;
  readonly name: string;
  readonly views: number;
}

const rows: ReadonlyArray<Widget> = [
  { id: 'w1', name: 'Summer kickoff banner', views: 24116 },
  { id: 'w2', name: 'Black Friday countdown', views: 982 },
];

function makeColumns(overrides?: Partial<TableColumn<Widget>>): ReadonlyArray<TableColumn<Widget>> {
  return [
    { id: 'name', header: 'Name', sortable: true, cell: (row) => row.name, ...overrides },
    { id: 'views', header: 'Views', numeric: true, sortable: true, cell: (row) => row.views },
  ];
}

function renderTable(extra?: {
  sort?: TableSortState;
  onSortChange?: (next: TableSortState) => void;
  rows?: ReadonlyArray<Widget>;
  loading?: boolean;
  emptyContent?: React.ReactNode;
  loadingContent?: React.ReactNode;
  rowActions?: (row: Widget) => React.ReactNode;
}) {
  // exactOptionalPropertyTypes: only pass optional props that are actually set.
  return render(
    <Table<Widget>
      caption="Widgets"
      columns={makeColumns()}
      rows={extra?.rows ?? rows}
      rowKey={(row) => row.id}
      {...(extra?.sort ? { sort: extra.sort } : {})}
      {...(extra?.onSortChange ? { onSortChange: extra.onSortChange } : {})}
      {...(extra?.emptyContent ? { emptyContent: extra.emptyContent } : {})}
      {...(extra?.loading !== undefined ? { loading: extra.loading } : {})}
      {...(extra?.loadingContent ? { loadingContent: extra.loadingContent } : {})}
      {...(extra?.rowActions ? { rowActions: extra.rowActions } : {})}
    />,
  );
}

afterEach(() => {
  cleanup();
});

describe('Table', () => {
  it('uses semantic table markup with a visually hidden caption and scoped headers', () => {
    const { container } = renderTable();

    const table = container.querySelector('table');
    expect(table).toBeTruthy();
    const caption = table?.querySelector('caption');
    expect(caption?.textContent).toBe('Widgets');
    expect(caption?.className).toContain('sr-only');

    const headers = screen.getAllByRole('columnheader');
    for (const header of headers) {
      expect(header.getAttribute('scope')).toBe('col');
    }
  });

  it('renders sortable headers as buttons with aria-sort only on the sorted th', () => {
    renderTable({ sort: { columnId: 'name', direction: 'ascending' } });

    const nameButton = screen.getByRole('button', { name: /Name/ });
    const viewsButton = screen.getByRole('button', { name: /Views/ });
    expect(nameButton).toBeTruthy();
    expect(viewsButton).toBeTruthy();

    const nameHeader = nameButton.closest('th');
    const viewsHeader = viewsButton.closest('th');
    expect(nameHeader?.getAttribute('aria-sort')).toBe('ascending');
    expect(viewsHeader?.hasAttribute('aria-sort')).toBe(false);
    expect(nameButton.textContent).toContain('sorted ascending');
  });

  it('toggles direction on the sorted column and starts ascending on a new column', () => {
    const onSortChange = vi.fn();
    renderTable({
      sort: { columnId: 'name', direction: 'ascending' },
      onSortChange,
    });

    fireEvent.click(screen.getByRole('button', { name: /Name/ }));
    expect(onSortChange).toHaveBeenLastCalledWith({ columnId: 'name', direction: 'descending' });

    fireEvent.click(screen.getByRole('button', { name: /Views/ }));
    expect(onSortChange).toHaveBeenLastCalledWith({ columnId: 'views', direction: 'ascending' });
  });

  it('right-aligns numeric columns in header and cells', () => {
    renderTable();

    const viewsButton = screen.getByRole('button', { name: /Views/ });
    expect(viewsButton.closest('th')?.className).toContain('text-right');

    const numericCell = screen.getByText('24116');
    expect(numericCell.className).toContain('text-right');
    expect(numericCell.className).toContain('tabular-nums');
  });

  it('renders the empty composition slot across all columns when there are no rows', () => {
    const { container } = renderTable({
      rows: [],
      emptyContent: <p>No widgets match these filters.</p>,
    });

    expect(screen.getByText('No widgets match these filters.')).toBeTruthy();
    const cell = screen.getByText('No widgets match these filters.').closest('td');
    expect(cell?.getAttribute('colSpan')).toBe('2');
    // Headers stay visible in the empty state.
    expect(container.querySelectorAll('th')).toHaveLength(2);
  });

  it('renders the loading composition slot instead of rows while loading', () => {
    renderTable({
      loading: true,
      loadingContent: <p>Loading widgets…</p>,
    });

    expect(screen.getByText('Loading widgets…')).toBeTruthy();
    expect(screen.queryByText('Summer kickoff banner')).toBeNull();
  });

  it('supports a row-action slot with a visually hidden header label', () => {
    renderTable({
      rowActions: (row) => <button type="button">Actions for {row.name}</button>,
    });

    expect(screen.getByText('Row actions').className).toContain('sr-only');
    expect(screen.getByRole('button', { name: 'Actions for Summer kickoff banner' })).toBeTruthy();

    // The actions column widens empty-state colSpan.
    cleanup();
    renderTable({
      rows: [],
      emptyContent: <p>Empty</p>,
      rowActions: () => <button type="button">x</button>,
    });
    expect(screen.getByText('Empty').closest('td')?.getAttribute('colSpan')).toBe('3');
  });

  it('applies the per-row class hook for row-level state styling', () => {
    render(
      <Table<Widget>
        caption="Widgets"
        columns={makeColumns()}
        rows={rows}
        rowKey={(row) => row.id}
        rowClassName={(row) =>
          row.id === 'w1' ? 'bg-warning-subtle hover:bg-warning-subtle' : undefined
        }
      />,
    );

    const pinnedCell = screen.getByText('Summer kickoff banner');
    const pinnedRow = pinnedCell.closest('tr');
    expect(pinnedRow?.className).toContain('bg-warning-subtle');
    // The consumer's hover class wins over the default hover treatment
    // (tailwind-merge drops the conflicting default).
    expect(pinnedRow?.className).toContain('hover:bg-warning-subtle');
    expect(pinnedRow?.className).not.toContain('hover:bg-canvas');

    const plainRow = screen.getByText('Black Friday countdown').closest('tr');
    expect(plainRow?.className).not.toContain('bg-warning-subtle');
    expect(plainRow?.className).toContain('hover:bg-canvas');
  });

  it('renders non-sortable header content as plain text', () => {
    render(
      <Table<Widget>
        caption="Widgets"
        columns={[{ id: 'name', header: 'Name', cell: (row) => row.name }]}
        rows={rows}
        rowKey={(row) => row.id}
      />,
    );

    expect(screen.queryByRole('button', { name: /Name/ })).toBeNull();
    expect(screen.getByText('Name').closest('th')?.hasAttribute('aria-sort')).toBe(false);
  });
});
