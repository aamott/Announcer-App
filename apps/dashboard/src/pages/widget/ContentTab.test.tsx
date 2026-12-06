import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { Announcement, Role, Widget } from '@announceit/types';
import type { ReactNode } from 'react';
import { withSession } from '../../test/session.js';
import type { WidgetState } from '../../widgets/useWidgets.js';
import type {
  AnnouncementActions,
  AnnouncementsListState,
} from '../../content/useAnnouncements.js';

let widgetState: WidgetState;
let listState: AnnouncementsListState;
let actions: AnnouncementActions;

vi.mock('../../widgets/useWidgets.js', () => ({
  useWidget: () => widgetState,
}));
vi.mock('../../content/useAnnouncements.js', () => ({
  useAnnouncements: () => listState,
  useAnnouncementActions: () => actions,
}));

const { ContentTab } = await import('./ContentTab.js');

const widget: Widget = {
  id: 'w1',
  ownerId: 'u1',
  type: 'announcement',
  name: 'Product updates',
  config: { themeId: 'default', tokens: {}, customCss: null, maxItems: null },
  status: 'active',
  deletedAt: null,
  firstServedAt: null,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
};

function announcement(id: string, title: string): Announcement {
  return {
    id,
    widgetId: 'w1',
    title,
    content: `${title} body`,
    published: true,
    startsAt: null,
    endsAt: null,
    sortOrder: 0,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  };
}

function renderTab(role: Role = 'owner') {
  const ui: ReactNode = (
    <MemoryRouter initialEntries={['/widgets/w1/content']}>
      <Routes>
        <Route path="/widgets/:widgetId/content" element={<ContentTab />} />
      </Routes>
    </MemoryRouter>
  );
  return render(<>{withSession(ui, { activeRole: role })}</>);
}

beforeEach(() => {
  widgetState = { widget, loading: false, error: null, reload: vi.fn(), setWidget: vi.fn() };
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

describe('ContentTab (widget detail)', () => {
  it('shows the per-widget empty state', () => {
    renderTab();
    expect(screen.getByText('No announcements for this widget')).toBeInTheDocument();
  });

  it('lists the widget announcements', () => {
    listState = { ...listState, announcements: [announcement('a1', 'First')] };
    renderTab();
    expect(screen.getByRole('article', { name: 'First' })).toBeInTheDocument();
  });

  it('opens the editor with the fixed widget as context (no picker)', () => {
    renderTab();
    fireEvent.click(screen.getByRole('button', { name: '+ New Announcement' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).queryByLabelText('Widget')).not.toBeInTheDocument();
    expect(within(dialog).getByText('Product updates')).toBeInTheDocument();
  });

  it('hides create from a viewer (role gating)', () => {
    renderTab('viewer');
    expect(screen.queryByRole('button', { name: '+ New Announcement' })).not.toBeInTheDocument();
  });
});
