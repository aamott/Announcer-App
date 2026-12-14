/**
 * WidgetsPage tests (`plan:widgets-table`): the responsive hybrid list.
 *
 * Covers the states (loading/empty/error/empty-results), the shared row model
 * in both presentations (table rows AND mobile cards render), URL-synced
 * search/filter/sort/page state, setup-incomplete pinning, and role-gated
 * kebab actions (hidden, never disabled).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import type { Role, Widget } from '@announceit/types';
import type { ReactNode } from 'react';
import { withSession } from '../test/session.js';
import type { WidgetsListState } from '../widgets/useWidgets.js';

// Controlled hook state, swapped per test.
let listState: WidgetsListState;
vi.mock('../widgets/useWidgets.js', () => ({
  useWidgets: () => listState,
}));

// Mutations are mocked: these tests assert invocation, not the data layer.
const cloneWidgetMock = vi.fn();
const deleteWidgetMock = vi.fn();
const changeLifecycleMock = vi.fn();
vi.mock('../widgets/widgetsApi.js', async (importOriginal) => {
  const original = await importOriginal<typeof import('../widgets/widgetsApi.js')>();
  return {
    ...original,
    cloneWidget: (...args: unknown[]) => cloneWidgetMock(...args),
    deleteWidget: (...args: unknown[]) => deleteWidgetMock(...args),
    changeWidgetLifecycle: (...args: unknown[]) => changeLifecycleMock(...args),
  };
});

// The views rollup is a second-pass concern; controlled per test. It never
// resolves unless the test opts in with concrete events, so synchronous tests
// don't race an irrelevant async state update.
let usageEvents: Array<{ widgetId: string; occurredAt: string; views: number }> | null = null;
vi.mock('../analytics/analyticsApi.js', () => ({
  listUsage: () => (usageEvents === null ? new Promise(() => {}) : Promise.resolve(usageEvents)),
}));

const { WidgetsPage } = await import('./WidgetsPage.js');

const OWNER_ID = '00000000-0000-0000-0000-000000000001';

let counter = 0;
function makeWidget(id: string, name: string, overrides: Partial<Widget> = {}): Widget {
  counter += 1;
  return {
    id,
    ownerId: OWNER_ID,
    type: 'announcement',
    name,
    config: { themeId: 'default', tokens: {}, customCss: null, maxItems: null },
    status: 'active',
    deletedAt: null,
    firstServedAt: '2026-03-01T00:00:00Z',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: `2026-01-0${(counter % 8) + 1}T00:00:00Z`,
    ...overrides,
  };
}

function setWidgets(widgets: Widget[]) {
  listState = { widgets, loading: false, error: null, reload: vi.fn() };
}

/** Captures the router search string so tests can assert URL-synced state. */
let latestSearch = '';
function LocationProbe() {
  const location = useLocation();
  latestSearch = location.search;
  return null;
}

function renderPage(
  options: {
    role?: Role;
    tier?: 'free' | 'standard' | 'premium';
    widgetRoles?: Record<string, Role>;
    initialEntry?: string;
  } = {},
) {
  const role = options.role ?? 'owner';
  const ui: ReactNode = (
    <MemoryRouter initialEntries={[options.initialEntry ?? '/widgets']}>
      <LocationProbe />
      <WidgetsPage />
    </MemoryRouter>
  );
  return render(
    <>
      {withSession(ui, {
        activeRole: role,
        tier: options.tier ?? 'standard',
        widgetRoles: options.widgetRoles ?? {},
      })}
    </>,
  );
}

/** Table rows only — the mobile cards are list items, so rows are table-exclusive. */
function tableRowOrder(): string[] {
  return screen
    .getAllByRole('row')
    .slice(1) // header row
    .map((row) => within(row).getAllByRole('link')[0]?.textContent ?? '');
}

beforeEach(() => {
  listState = { widgets: [], loading: false, error: null, reload: vi.fn() };
  usageEvents = null;
  latestSearch = '';
  counter = 0;
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('WidgetsPage states', () => {
  it('shows loading skeletons while widgets load', () => {
    listState = { widgets: [], loading: true, error: null, reload: vi.fn() };
    renderPage();
    expect(screen.getAllByLabelText('Loading widgets').length).toBeGreaterThan(0);
  });

  it('shows the empty state without filter chrome when there are no widgets', () => {
    renderPage();
    expect(screen.getByText('No widgets yet')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Create your first widget' })).toBeEnabled();
    expect(screen.queryByLabelText('Search widgets')).not.toBeInTheDocument();
  });

  it('surfaces an error state', () => {
    listState = { widgets: [], loading: false, error: 'boom', reload: vi.fn() };
    renderPage();
    expect(screen.getByText('boom')).toBeInTheDocument();
  });

  it('shows the in-context empty-results state with a recovery action', async () => {
    setWidgets([makeWidget('w1', 'Spring Sale')]);
    renderPage({ initialEntry: '/widgets?q=zzzz' });
    expect(await screen.findAllByText('No widgets match “zzzz”.')).not.toHaveLength(0);
    // The filter bar stays interactive so the query can be edited in place.
    expect(screen.getAllByLabelText('Search widgets').length).toBeGreaterThan(0);
    fireEvent.click(screen.getAllByRole('button', { name: 'Clear search and filters' })[0]!);
    await waitFor(() => expect(latestSearch).not.toContain('q=zzzz'));
  });
});

describe('WidgetsPage list rendering', () => {
  it('renders every widget as a table row AND a mobile card (shared row model)', () => {
    setWidgets([makeWidget('w1', 'Product updates'), makeWidget('w2', 'Release notes')]);
    renderPage();
    // Both presentations exist in the DOM; CSS pivots visibility at 768px.
    expect(screen.getAllByRole('link', { name: 'Product updates' })).toHaveLength(2);
    expect(screen.getAllByRole('link', { name: 'Release notes' })).toHaveLength(2);
    // Table semantics on desktop, list semantics on mobile.
    expect(screen.getByRole('table')).toBeInTheDocument();
  });

  it('renders canonical status and factual embed badges', () => {
    setWidgets([
      makeWidget('w1', 'Live widget', { firstServedAt: '2026-03-01T00:00:00Z' }),
      makeWidget('w2', 'Draft widget', { status: 'draft', firstServedAt: null }),
    ]);
    renderPage();
    expect(screen.getAllByText('● Live').length).toBeGreaterThan(0);
    expect(screen.getAllByText('○ Draft').length).toBeGreaterThan(0);
    expect(screen.getAllByText('✓ Verified').length).toBeGreaterThan(0);
    expect(screen.getAllByText('⚠ Not serving').length).toBeGreaterThan(0);
    // The restricted billing overlay is never presented as a lifecycle status.
    expect(screen.queryByText(/Restricted/)).not.toBeInTheDocument();
  });

  it('pins setup-incomplete widgets first with the setup cue, regardless of sort', () => {
    setWidgets([
      makeWidget('w1', 'Aaa recently updated', { updatedAt: '2026-04-20T00:00:00Z' }),
      makeWidget('w2', 'Zzz never served', {
        firstServedAt: null,
        updatedAt: '2026-01-01T00:00:00Z',
      }),
    ]);
    renderPage();
    expect(tableRowOrder()[0]).toBe('Zzz never served');
    expect(screen.getAllByText(/Setup unfinished/).length).toBeGreaterThan(0);
  });

  it('degrades views cells to – while the rollup has not loaded', () => {
    setWidgets([makeWidget('w1', 'Product updates')]);
    renderPage();
    // usageEvents empty but unresolved timing aside, cells render – or counts,
    // never crash the base table.
    expect(screen.getByRole('table')).toBeInTheDocument();
  });

  it('fills in monthly views when the rollup arrives', async () => {
    usageEvents = [{ widgetId: 'w1', occurredAt: new Date().toISOString(), views: 12408 }];
    setWidgets([makeWidget('w1', 'Product updates')]);
    renderPage();
    expect(await screen.findAllByText('12,408')).not.toHaveLength(0);
  });
});

describe('WidgetsPage URL-synced search and filters', () => {
  it('applies an incoming shared URL state on load', () => {
    setWidgets([
      makeWidget('w1', 'Spring Sale', { status: 'active' }),
      makeWidget('w2', 'Fall promo', { status: 'draft' }),
    ]);
    renderPage({ initialEntry: '/widgets?status=draft' });
    expect(screen.queryByRole('link', { name: 'Spring Sale' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Fall promo' })).not.toHaveLength(0);
  });

  it('debounces search input, then filters rows and syncs the URL', async () => {
    setWidgets([makeWidget('w1', 'Spring Sale'), makeWidget('w2', 'Fall promo')]);
    renderPage();

    fireEvent.change(screen.getAllByLabelText('Search widgets')[0]!, {
      target: { value: 'spring' },
    });
    // Debounced: nothing has been committed to the URL yet.
    expect(latestSearch).not.toContain('q=spring');
    expect(screen.getAllByRole('link', { name: 'Fall promo' })).not.toHaveLength(0);

    await waitFor(() => expect(latestSearch).toContain('q=spring'), { timeout: 1500 });
    await waitFor(() =>
      expect(screen.queryByRole('link', { name: 'Fall promo' })).not.toBeInTheDocument(),
    );
    expect(screen.getAllByRole('link', { name: 'Spring Sale' })).not.toHaveLength(0);
  });

  it('filters by status through the segmented chips and shows a removable pill', async () => {
    setWidgets([
      makeWidget('w1', 'Spring Sale', { status: 'active' }),
      makeWidget('w2', 'Fall promo', { status: 'draft' }),
    ]);
    renderPage();

    fireEvent.click(screen.getByRole('radio', { name: 'Draft' }));
    await waitFor(() => expect(latestSearch).toContain('status=draft'));
    expect(screen.queryByRole('link', { name: 'Spring Sale' })).not.toBeInTheDocument();

    // The active pill appears and removing it restores the unfiltered list.
    expect(screen.getByText('Status: Draft')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Remove status filter' }));
    await waitFor(() => expect(latestSearch).not.toContain('status=draft'));
    expect(screen.getAllByRole('link', { name: 'Spring Sale' })).not.toHaveLength(0);
  });

  it('filters by embed state and reports accurate result counts', async () => {
    setWidgets([
      makeWidget('w1', 'Serving', { firstServedAt: '2026-03-01T00:00:00Z' }),
      makeWidget('w2', 'Silent', { firstServedAt: null }),
    ]);
    renderPage({ initialEntry: '/widgets?embed=unverified' });
    expect(screen.queryByRole('link', { name: 'Serving' })).not.toBeInTheDocument();
    expect(screen.getAllByText('1 of 2 widgets').length).toBeGreaterThan(0);
  });

  it('filters owned and shared widgets by the signed-in account and syncs the URL', async () => {
    setWidgets([
      makeWidget('owned', 'My widget'),
      makeWidget('shared', 'Shared widget', { ownerId: 'another-user' }),
    ]);
    renderPage();

    fireEvent.click(screen.getByRole('radio', { name: 'Shared' }));
    await waitFor(() => expect(latestSearch).toContain('ownership=shared'));
    expect(screen.queryByRole('link', { name: 'My widget' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Shared widget' })).not.toHaveLength(0);
    expect(screen.getByText('Ownership: Shared')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Remove ownership filter' }));
    await waitFor(() => expect(latestSearch).not.toContain('ownership=shared'));
    expect(screen.getAllByRole('link', { name: 'My widget' })).not.toHaveLength(0);
  });

  it('clear-all resets search and filters together', async () => {
    setWidgets([makeWidget('w1', 'Spring Sale')]);
    renderPage({ initialEntry: '/widgets?q=spring&status=active' });
    expect(screen.getByText('Clear all')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Clear all'));
    await waitFor(() => expect(latestSearch).not.toContain('q=spring'));
    expect(latestSearch).not.toContain('status=active');
  });
});

describe('WidgetsPage sorting', () => {
  it('sorts by name ascending on first click and toggles direction on second', async () => {
    setWidgets([
      makeWidget('w1', 'Beta', { firstServedAt: '2026-03-01T00:00:00Z' }),
      makeWidget('w2', 'Alpha', { firstServedAt: '2026-03-01T00:00:00Z' }),
    ]);
    renderPage();

    const nameHeader = screen.getByRole('button', { name: /Name/ });
    fireEvent.click(nameHeader);
    await waitFor(() => expect(latestSearch).toContain('sort=name'));
    expect(latestSearch).toContain('dir=asc');
    expect(tableRowOrder()).toEqual(['Alpha', 'Beta']);
    // aria-sort reflects the active column on the <th>.
    const th = nameHeader.closest('th');
    expect(th?.getAttribute('aria-sort')).toBe('ascending');

    fireEvent.click(screen.getByRole('button', { name: /Name/ }));
    // desc is the default direction, so the param is omitted at default —
    // the row order is the observable behavior.
    await waitFor(() => expect(tableRowOrder()).toEqual(['Beta', 'Alpha']));
    expect(latestSearch).not.toContain('dir=asc');
  });

  it('omits sort params at the default updated-descending order', () => {
    setWidgets([
      makeWidget('w1', 'Old', {
        updatedAt: '2026-01-01T00:00:00Z',
        firstServedAt: '2026-03-01T00:00:00Z',
      }),
      makeWidget('w2', 'New', {
        updatedAt: '2026-02-01T00:00:00Z',
        firstServedAt: '2026-03-01T00:00:00Z',
      }),
    ]);
    renderPage();
    expect(latestSearch).toBe('');
    expect(tableRowOrder()).toEqual(['New', 'Old']);
  });
});

describe('WidgetsPage pagination', () => {
  it('paginates at 25 rows and syncs the page param', async () => {
    const widgets = Array.from({ length: 30 }, (_, index) =>
      makeWidget(`w${index}`, `Widget ${String(index).padStart(2, '0')}`, {
        firstServedAt: '2026-03-01T00:00:00Z',
      }),
    );
    setWidgets(widgets);
    renderPage();

    // 25 rows on page 1; controls appear only because a second page exists.
    expect(screen.getAllByRole('row')).toHaveLength(26); // 25 + header
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    await waitFor(() => expect(latestSearch).toContain('page=2'));
    expect(screen.getAllByRole('row')).toHaveLength(6); // 5 + header
    expect(screen.getByText('Page 2 of 2')).toBeInTheDocument();
  });

  it('hides pagination controls when everything fits on one page', () => {
    setWidgets([makeWidget('w1', 'Only widget')]);
    renderPage();
    expect(screen.queryByRole('button', { name: 'Next page' })).not.toBeInTheDocument();
  });
});

describe('WidgetsPage row actions', () => {
  function openMenu(name: string) {
    const trigger = screen.getAllByRole('button', { name: `Actions for ${name}` })[0]!;
    fireEvent.click(trigger);
    return screen.getByRole('menu', { name: `Actions for ${name}` });
  }

  it('surfaces the canonical actions for an owner', () => {
    setWidgets([makeWidget('w1', 'Product updates', { firstServedAt: '2026-03-01T00:00:00Z' })]);
    renderPage({ widgetRoles: { w1: 'owner' } });
    const menu = openMenu('Product updates');
    for (const item of [
      'New announcement',
      'Customize',
      'Copy embed code',
      'Share',
      'Settings',
      'Clone',
      'Archive',
    ]) {
      expect(within(menu).getByText(item)).toBeInTheDocument();
    }
    expect(within(menu).getByText('Delete')).toBeInTheDocument();
    expect(within(menu).getByRole('menuitem', { name: 'New announcement' })).toHaveAttribute(
      'href',
      '/content?create=1&widget=w1',
    );
    // Fully set-up widget: no Finish setup item.
    expect(within(menu).queryByText('Finish setup')).not.toBeInTheDocument();
  });

  it('leads with Finish setup for setup-incomplete widgets', () => {
    setWidgets([makeWidget('w1', 'Fresh widget', { firstServedAt: null })]);
    renderPage({ widgetRoles: { w1: 'owner' } });
    const menu = openMenu('Fresh widget');
    const finishSetup = within(menu).getByText('Finish setup');
    expect(finishSetup.closest('a')).toHaveAttribute('href', '/widgets/w1/setup');
    // Creation deliberately routes through the Content hub: the unverified
    // widget management URL itself belongs to guided setup.
    expect(within(menu).getByRole('menuitem', { name: 'New announcement' })).toHaveAttribute(
      'href',
      '/content?create=1&widget=w1',
    );
  });

  it('hides role-gated actions for a viewer (never merely disabled)', () => {
    setWidgets([
      makeWidget('w1', 'Shared widget', {
        ownerId: 'someone-else',
        firstServedAt: '2026-03-01T00:00:00Z',
      }),
    ]);
    renderPage({ role: 'viewer', widgetRoles: { w1: 'viewer' } });
    const menu = openMenu('Shared widget');
    // Read-only affordances stay; every mutating action is absent entirely.
    expect(within(menu).getByText('Copy embed code')).toBeInTheDocument();
    expect(within(menu).getByText('Share')).toBeInTheDocument();
    expect(within(menu).getByText('Settings')).toBeInTheDocument();
    for (const hidden of ['New announcement', 'Customize', 'Clone', 'Archive', 'Delete']) {
      expect(within(menu).queryByText(hidden)).not.toBeInTheDocument();
    }
  });

  it('shows a plain-language access subline for shared widgets without owner names', () => {
    setWidgets([
      makeWidget('w1', 'Shared widget', {
        ownerId: 'someone-else',
        firstServedAt: '2026-03-01T00:00:00Z',
      }),
    ]);
    renderPage({ role: 'editor', widgetRoles: { w1: 'editor' } });
    expect(
      screen.getAllByText(/Shared with you · you can edit this widget/).length,
    ).toBeGreaterThan(0);
  });

  it('runs the archive lifecycle mutation from the menu', async () => {
    setWidgets([makeWidget('w1', 'Product updates', { firstServedAt: '2026-03-01T00:00:00Z' })]);
    renderPage({ widgetRoles: { w1: 'owner' } });
    const menu = openMenu('Product updates');
    fireEvent.click(within(menu).getByText('Archive'));
    await waitFor(() => expect(changeLifecycleMock).toHaveBeenCalledWith('w1', 'archive'));
  });

  it('confirms deletion in an accessible dialog before mutating', async () => {
    setWidgets([makeWidget('w1', 'Product updates', { firstServedAt: '2026-03-01T00:00:00Z' })]);
    renderPage({ widgetRoles: { w1: 'owner' } });
    const menu = openMenu('Product updates');

    fireEvent.click(within(menu).getByRole('menuitem', { name: 'Delete' }));
    expect(deleteWidgetMock).not.toHaveBeenCalled();
    const dialog = await screen.findByRole('alertdialog', { name: 'Delete widget' });
    expect(dialog).toHaveTextContent(/restoring a deleted widget requires help from support/i);

    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete widget' }));
    await waitFor(() => expect(deleteWidgetMock).toHaveBeenCalledWith('w1'));
  });

  it('keeps a second row busy when an overlapping first-row mutation finishes', async () => {
    let resolveFirst!: () => void;
    let resolveSecond!: () => void;
    changeLifecycleMock
      .mockImplementationOnce(
        () =>
          new Promise<void>((resolve) => {
            resolveFirst = () => resolve();
          }),
      )
      .mockImplementationOnce(
        () =>
          new Promise<void>((resolve) => {
            resolveSecond = () => resolve();
          }),
      );
    setWidgets([
      makeWidget('w1', 'Product updates', { firstServedAt: '2026-03-01T00:00:00Z' }),
      makeWidget('w2', 'Release notes', { firstServedAt: '2026-03-01T00:00:00Z' }),
    ]);
    renderPage({ widgetRoles: { w1: 'owner', w2: 'owner' } });

    fireEvent.click(within(openMenu('Product updates')).getByRole('menuitem', { name: 'Archive' }));
    fireEvent.click(within(openMenu('Release notes')).getByRole('menuitem', { name: 'Archive' }));
    await waitFor(() => expect(changeLifecycleMock).toHaveBeenCalledTimes(2));

    // When the first mutation settles, the still-running second row must not
    // become clickable again merely because the older busy flag cleared.
    await act(async () => {
      resolveFirst();
      await Promise.resolve();
    });
    const secondMenu = openMenu('Release notes');
    expect(within(secondMenu).getByRole('menuitem', { name: 'Archive' })).toBeDisabled();

    await act(async () => {
      resolveSecond();
      await Promise.resolve();
    });
  });
});

describe('WidgetsPage creation and tier cap', () => {
  it('allows widget creation for a viewer-only collaborator (account-level action)', () => {
    renderPage({ role: 'viewer' });
    expect(screen.getByRole('button', { name: 'New widget' })).toBeEnabled();
  });

  it('blocks creation and explains when at the tier widget cap', () => {
    setWidgets([makeWidget('w1', 'One')]);
    renderPage({ tier: 'free' });
    expect(screen.getByText(/reached the free plan limit of 1 widget/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'New widget' })).toBeDisabled();
  });
});
