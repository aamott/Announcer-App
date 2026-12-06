import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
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

function renderPage(role: Role = 'owner', widgetRoles?: Readonly<Record<string, Role>>) {
  const ui: ReactNode = (
    <MemoryRouter>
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

beforeEach(() => {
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

  it('guides the user to create a widget first when none exist', () => {
    widgetsState = { ...widgetsState, widgets: [] };
    renderPage();
    expect(screen.getByText('No widgets yet')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to Widgets' })).toHaveAttribute('href', '/widgets');
  });

  it('shows the empty state when a widget exists but has no announcements', () => {
    renderPage();
    expect(screen.getByText('No announcements yet')).toBeInTheDocument();
  });

  it('lists announcements across widgets', () => {
    widgetsState = {
      ...widgetsState,
      widgets: [widget('w1', 'Product updates'), widget('w2', 'Release notes')],
    };
    listState = {
      ...listState,
      announcements: [announcement('a1', 'w1', 'First'), announcement('a2', 'w2', 'Second')],
    };
    renderPage();
    expect(screen.getByRole('article', { name: 'First' })).toBeInTheDocument();
    expect(screen.getByRole('article', { name: 'Second' })).toBeInTheDocument();
  });

  it('filters the list by widget', () => {
    widgetsState = {
      ...widgetsState,
      widgets: [widget('w1', 'Product updates'), widget('w2', 'Release notes')],
    };
    listState = {
      ...listState,
      announcements: [announcement('a1', 'w1', 'First'), announcement('a2', 'w2', 'Second')],
    };
    renderPage();
    fireEvent.change(screen.getByLabelText('Widget'), { target: { value: 'w2' } });
    expect(screen.queryByRole('article', { name: 'First' })).not.toBeInTheDocument();
    expect(screen.getByRole('article', { name: 'Second' })).toBeInTheDocument();
  });

  it('filters the list by published status', () => {
    listState = {
      ...listState,
      announcements: [
        announcement('a1', 'w1', 'Live', true),
        announcement('a2', 'w1', 'Hidden', false),
      ],
    };
    renderPage();
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'unpublished' } });
    expect(screen.queryByRole('article', { name: 'Live' })).not.toBeInTheDocument();
    expect(screen.getByRole('article', { name: 'Hidden' })).toBeInTheDocument();
  });

  it('opens the create dialog from the header action', () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: '+ Create Content' }));
    const dialog = screen.getByRole('dialog');
    expect(dialog).toBeInTheDocument();
    // The hub create flow renders the widget picker inside the dialog.
    expect(within(dialog).getByLabelText('Widget')).toBeInTheDocument();
    expect(
      within(dialog).getByRole('button', { name: 'Publish announcement' }),
    ).toBeInTheDocument();
  });

  it('hides the create action from a viewer (role gating)', () => {
    renderPage('viewer');
    expect(screen.queryByRole('button', { name: '+ Create Content' })).not.toBeInTheDocument();
  });

  it('shows view-only guidance when no widget is publishable', () => {
    renderPage('viewer');
    expect(screen.getByText(/view-only access/)).toBeInTheDocument();
  });

  it('does not claim viewer-only when at least one widget is publishable', () => {
    widgetsState = {
      ...widgetsState,
      widgets: [widget('w1', 'Product updates'), widget('w2', 'Release notes')],
    };
    renderPage('owner', { w1: 'owner', w2: 'viewer' });
    expect(screen.queryByText(/view-only access/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: '+ Create Content' })).toBeInTheDocument();
  });

  it('gates each row by its own widget role in a mixed-role account', () => {
    widgetsState = {
      ...widgetsState,
      widgets: [widget('w1', 'Product updates'), widget('w2', 'Release notes')],
    };
    listState = {
      ...listState,
      announcements: [announcement('a1', 'w1', 'First'), announcement('a2', 'w2', 'Second')],
    };
    // Owner on w1, viewer on w2: the w2 row must not inherit w1's owner powers.
    renderPage('owner', { w1: 'owner', w2: 'viewer' });

    const ownedRow = screen.getByRole('article', { name: 'First' });
    expect(within(ownedRow).getByRole('button', { name: 'Edit' })).toBeInTheDocument();
    expect(within(ownedRow).getByRole('button', { name: 'Delete' })).toBeInTheDocument();

    const viewerRow = screen.getByRole('article', { name: 'Second' });
    expect(within(viewerRow).queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    expect(within(viewerRow).queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
  });

  it('hides all row actions for a viewer-only account', () => {
    widgetsState = {
      ...widgetsState,
      widgets: [widget('w1', 'Product updates'), widget('w2', 'Release notes')],
    };
    listState = {
      ...listState,
      announcements: [announcement('a1', 'w1', 'First'), announcement('a2', 'w2', 'Second')],
    };
    renderPage('viewer', { w1: 'viewer', w2: 'viewer' });
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
  });

  it('limits the create-dialog picker to publishable widgets', () => {
    widgetsState = {
      ...widgetsState,
      widgets: [widget('w1', 'Product updates'), widget('w2', 'Release notes')],
    };
    renderPage('owner', { w1: 'owner', w2: 'viewer' });
    fireEvent.click(screen.getByRole('button', { name: '+ Create Content' }));
    const picker = within(screen.getByRole('dialog')).getByLabelText('Widget');
    const optionLabels = within(picker)
      .getAllByRole('option')
      .map((o) => o.textContent);
    expect(optionLabels).toEqual(['Product updates']);
  });

  it('shows the create action when the user owns at least one widget among viewer-only ones', () => {
    widgetsState = {
      ...widgetsState,
      widgets: [widget('w1', 'Product updates'), widget('w2', 'Release notes')],
    };
    // Owner of nothing on screen except w2 — order in the list must not matter.
    renderPage('viewer', { w1: 'viewer', w2: 'announcement_manager' });
    expect(screen.getByRole('button', { name: '+ Create Content' })).toBeInTheDocument();
  });
});
