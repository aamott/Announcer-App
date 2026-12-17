import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { Announcement, Role, Widget } from '@announceit/types';
import type { ReactNode } from 'react';
import { withSession } from '../test/session.js';
import type { WidgetsListState } from '../widgets/useWidgets.js';
import type { AnnouncementActions, AnnouncementsListState } from '../content/useAnnouncements.js';

// Controlled hook state, swapped per test.
let widgetsState: WidgetsListState;
let listState: AnnouncementsListState;
let actions: AnnouncementActions;

vi.mock('../widgets/useWidgets.js', () => ({
  useWidgets: () => widgetsState,
}));
vi.mock('../content/useAnnouncements.js', () => ({
  useAnnouncements: () => listState,
  useAnnouncementActions: () => actions,
}));
vi.mock('../api/billing.js', () => ({
  useBillingStatus: () => ({
    status: null,
    loading: false,
    error: null,
    reload: vi.fn(),
    apply: vi.fn(),
  }),
}));

const { ContentPage } = await import('./ContentPage.js');

function widget(id: string, name: string): Widget {
  return {
    id,
    ownerId: 'u1',
    type: 'announcement',
    name,
    config: { themeId: 'default', tokens: {}, customCss: null, maxItems: null },
    status: 'active',
    deletedAt: null,
    firstServedAt: null,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  };
}

function announcement(id: string, widgetId: string, title: string, published = true): Announcement {
  return {
    id,
    widgetId,
    title,
    content: `${title} body`,
    published,
    startsAt: null,
    endsAt: null,
    sortOrder: 0,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  };
}

function renderPage(
  role: Role = 'owner',
  widgetRoles?: Readonly<Record<string, Role>>,
  initialEntries: string[] = ['/content'],
) {
  const ui: ReactNode = (
    <MemoryRouter initialEntries={initialEntries}>
      <ContentPage />
    </MemoryRouter>
  );
  return render(
    <>
      {withSession(ui, {
        activeRole: role,
        ...(widgetRoles === undefined ? {} : { widgetRoles }),
      })}
    </>,
  );
}

function twoWidgetSetup() {
  widgetsState = {
    ...widgetsState,
    widgets: [widget('w1', 'Product updates'), widget('w2', 'Release notes')],
  };
  listState = {
    ...listState,
    announcements: [announcement('a1', 'w1', 'First'), announcement('a2', 'w2', 'Second')],
  };
}

beforeEach(() => {
  window.localStorage.clear();
  widgetsState = {
    widgets: [widget('w1', 'Product updates')],
    loading: false,
    error: null,
    reload: vi.fn(),
  };
  listState = { announcements: [], loading: false, error: null, reload: vi.fn() };
  actions = {
    busy: false,
    error: null,
    notice: null,
    clear: vi.fn(),
    create: vi.fn(async () => true),
    update: vi.fn(async () => true),
    remove: vi.fn(async () => true),
  };
});
afterEach(() => vi.clearAllMocks());

describe('ContentPage (Content hub)', () => {
  it('shows a loading spinner while data loads', () => {
    listState = { ...listState, loading: true };
    renderPage();
    expect(screen.getByLabelText('Loading announcements')).toBeInTheDocument();
  });

  it('explains content needs a widget first when none exist', () => {
    widgetsState = { ...widgetsState, widgets: [] };
    renderPage();
    expect(screen.getByText('Content needs somewhere to live.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '+ Create a widget' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /follow the setup checklist/ })).toHaveAttribute(
      'href',
      '/',
    );
  });

  it('shows the zero-content state with a clear creation path', () => {
    renderPage();
    expect(screen.getByText('No announcements yet')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: '+ Create your first announcement' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Product updates is available as a destination/)).toBeInTheDocument();
  });

  it('lists announcements across widgets with canonical status language', () => {
    twoWidgetSetup();
    renderPage();
    // Desktop table and mobile cards both render in jsdom.
    expect(screen.getAllByText('First').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Second').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Live').length).toBeGreaterThan(0);
    // The retired "Unpublished" vocabulary is gone.
    expect(screen.queryByText(/unpublished/i)).not.toBeInTheDocument();
    expect(screen.getByText(/2 announcements across 2 widgets/)).toBeInTheDocument();
  });

  it('opens the exact agent draft and shows who drafted it', async () => {
    listState = {
      ...listState,
      announcements: [
        {
          ...announcement('agent-draft', 'w1', 'Site update', false),
          agentConnectionName: 'Release editor',
        },
      ],
    };
    renderPage('owner', undefined, ['/content?edit=agent-draft']);
    const editor = await screen.findByRole('dialog', { name: 'Edit announcement' });
    expect(within(editor).getByText('Drafted by Release editor')).toBeVisible();
    expect(within(editor).getByLabelText('Title')).toHaveValue('Site update');
    expect(within(editor).getByRole('radio', { name: 'Draft' })).toBeChecked();
  });

  it('shows widget-health markers per row', () => {
    twoWidgetSetup();
    renderPage();
    expect(screen.getAllByText('not embedded').length).toBeGreaterThan(0);
  });

  it('filters the list by widget through the URL-synced select', () => {
    twoWidgetSetup();
    renderPage();
    fireEvent.change(screen.getByLabelText('Filter by widget'), { target: { value: 'w2' } });
    expect(screen.queryByText('First')).not.toBeInTheDocument();
    expect(screen.getAllByText('Second').length).toBeGreaterThan(0);
    expect(screen.getByText(/1 of 2 announcements shown/)).toBeInTheDocument();
  });

  it('filters by canonical draft status through the segmented control', () => {
    listState = {
      ...listState,
      announcements: [
        announcement('a1', 'w1', 'Live one', true),
        announcement('a2', 'w1', 'Hidden one', false),
      ],
    };
    renderPage();
    fireEvent.click(screen.getByRole('radio', { name: 'Draft' }));
    expect(screen.queryByText('Live one')).not.toBeInTheDocument();
    expect(screen.getAllByText('Hidden one').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Draft').length).toBeGreaterThan(0);
  });

  it('searches titles and bodies case-insensitively', async () => {
    twoWidgetSetup();
    renderPage();
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'second body' } });
    // SearchInput debounces; wait for the filtered list to settle.
    await screen.findByText(/1 of 2 announcements shown/);
    expect(screen.queryAllByText('First')).toHaveLength(0);
    expect(screen.getAllByText('Second').length).toBeGreaterThan(0);
  });

  it('shows the guided empty-results state with a clear-filters action', async () => {
    twoWidgetSetup();
    renderPage();
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'zzz-no-match' } });
    expect(await screen.findByText(/No announcements match these filters/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(screen.getAllByText('First').length).toBeGreaterThan(0);
  });

  it('deep-links filtered views through the URL (attention-item handoff)', () => {
    listState = {
      ...listState,
      announcements: [
        announcement('a1', 'w1', 'Live one', true),
        announcement('a2', 'w1', 'Hidden one', false),
      ],
    };
    renderPage('owner', undefined, ['/content?status=draft']);
    expect(screen.queryByText('Live one')).not.toBeInTheDocument();
    expect(screen.getAllByText('Hidden one').length).toBeGreaterThan(0);
  });

  it('opens the create editor from the header action', () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /\+ New/ }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByLabelText('Widget')).toBeInTheDocument();
    expect(
      within(dialog).getByRole('button', { name: 'Publish announcement' }),
    ).toBeInTheDocument();
  });

  it('opens the create editor from the ?create=1 deep link', () => {
    renderPage('owner', undefined, ['/content?create=1']);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('preselects the publishable widget named by the creation deep link', () => {
    twoWidgetSetup();
    renderPage('owner', { w1: 'owner', w2: 'owner' }, ['/content?create=1&widget=w2']);
    const picker = within(screen.getByRole('dialog')).getByLabelText('Widget');
    expect(picker).toHaveValue('w2');
  });

  it('falls back to a publishable widget when the deep-linked widget is not publishable', () => {
    twoWidgetSetup();
    renderPage('owner', { w1: 'owner', w2: 'viewer' }, ['/content?create=1&widget=w2']);
    const picker = within(screen.getByRole('dialog')).getByLabelText('Widget');
    expect(picker).toHaveValue('w1');
  });

  it('opens the edit editor from the ?edit deep link when the role allows', () => {
    listState = { ...listState, announcements: [announcement('a1', 'w1', 'First')] };
    renderPage('owner', undefined, ['/content?edit=a1']);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByDisplayValue('First')).toBeInTheDocument();
  });

  it('fails closed on the ?edit deep link for viewers', () => {
    listState = { ...listState, announcements: [announcement('a1', 'w1', 'First')] };
    renderPage('viewer', { w1: 'viewer' }, ['/content?edit=a1']);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('hides the create action from a viewer (role gating)', () => {
    renderPage('viewer');
    expect(screen.queryByRole('button', { name: /\+ New/ })).not.toBeInTheDocument();
  });

  it('shows view-only guidance when no widget is publishable', () => {
    renderPage('viewer');
    expect(screen.getByText(/view-only access/)).toBeInTheDocument();
  });

  it('gates each row kebab by its own widget role in a mixed-role account', () => {
    twoWidgetSetup();
    renderPage('owner', { w1: 'owner', w2: 'viewer' });

    // Owner row: the kebab exists and exposes Edit + Delete….
    expect(screen.getAllByRole('button', { name: 'Actions for First' }).length).toBeGreaterThan(0);
    fireEvent.click(screen.getAllByRole('button', { name: 'Actions for First' })[0] as HTMLElement);
    expect(screen.getByRole('menuitem', { name: 'Edit' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Delete…' })).toBeInTheDocument();

    // Viewer row: no kebab at all (hide, never disable).
    expect(screen.queryByRole('button', { name: 'Actions for Second' })).not.toBeInTheDocument();
  });

  it('asks for confirmation before deleting from the row menu', async () => {
    listState = { ...listState, announcements: [announcement('a1', 'w1', 'First')] };
    renderPage();
    fireEvent.click(screen.getAllByRole('button', { name: 'Actions for First' })[0] as HTMLElement);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete…' }));

    expect(screen.getByText(/This cannot be undone/)).toBeInTheDocument();
    expect(actions.remove).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Delete announcement' }));
    expect(actions.remove).toHaveBeenCalled();
    // The mocked removal resolves asynchronously; let the success path close
    // the dialog inside React's act batching instead of after the test body.
    await waitFor(() =>
      expect(screen.queryByText(/This cannot be undone/)).not.toBeInTheDocument(),
    );
  });

  it('limits the create-editor picker to publishable widgets', () => {
    twoWidgetSetup();
    renderPage('owner', { w1: 'owner', w2: 'viewer' });
    fireEvent.click(screen.getByRole('button', { name: /\+ New/ }));
    const picker = within(screen.getByRole('dialog')).getByLabelText('Widget');
    const optionLabels = within(picker)
      .getAllByRole('option')
      .map((o) => o.textContent);
    expect(optionLabels).toEqual(['Product updates']);
  });

  it('offers feed destinations and submits the selected FAQ through the shared editor', async () => {
    widgetsState = {
      ...widgetsState,
      widgets: [
        widget('w1', 'Announcements'),
        { ...widget('w2', 'Blog'), type: 'blog' },
        { ...widget('w3', 'FAQ'), type: 'faq' },
        { ...widget('w4', 'Callout'), type: 'callout' },
      ],
    };
    listState = { ...listState, announcements: [announcement('a1', 'w2', 'First blog post')] };
    renderPage('owner', { w1: 'owner', w2: 'owner', w3: 'owner', w4: 'owner' });
    expect(screen.getByRole('table', { name: 'Entries across all widgets' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Entry list' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /\+ New/ }));
    const dialog = within(screen.getByRole('dialog'));
    const picker = dialog.getByLabelText('Widget');
    expect(
      within(picker)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['Announcements', 'Blog', 'FAQ']);

    fireEvent.change(picker, { target: { value: 'w2' } });
    expect(dialog.getByLabelText('Post')).toBeInTheDocument();
    fireEvent.change(picker, { target: { value: 'w3' } });
    fireEvent.change(dialog.getByLabelText('Question'), { target: { value: 'How?' } });
    fireEvent.change(dialog.getByLabelText('Answer'), { target: { value: 'Like this.' } });
    fireEvent.click(dialog.getByRole('radio', { name: 'Draft' }));
    fireEvent.click(dialog.getByRole('button', { name: 'Preview question' }));
    expect(dialog.getByTitle('Preview question')).toHaveAttribute(
      'srcdoc',
      expect.stringContaining('Like this.'),
    );
    fireEvent.click(dialog.getByRole('button', { name: 'Save question' }));
    await waitFor(() =>
      expect(actions.create).toHaveBeenCalledWith(
        expect.objectContaining({
          widgetId: 'w3',
          title: 'How?',
          content: 'Like this.',
          published: false,
        }),
        'faq',
      ),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});
