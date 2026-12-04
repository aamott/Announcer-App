import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { Role, Widget } from '@announceit/types';
import type { ReactNode } from 'react';
import { withSession } from '../test/session.js';
import type { WidgetsListState } from '../widgets/useWidgets.js';

// Controlled hook state, swapped per test.
let widgetsState: WidgetsListState;
vi.mock('../widgets/useWidgets.js', () => ({
  useWidgets: () => widgetsState,
}));
vi.mock('../content/useAnnouncements.js', () => ({
  useAnnouncements: () => ({ announcements: [], loading: false, error: null, reload: vi.fn() }),
}));

const { OverviewPage } = await import('./OverviewPage.js');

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

function renderPage(widgetRoles: Readonly<Record<string, Role>>) {
  const ui: ReactNode = (
    <MemoryRouter>
      <OverviewPage />
    </MemoryRouter>
  );
  return render(<>{withSession(ui, { widgetRoles })}</>);
}

beforeEach(() => {
  window.localStorage.clear();
  widgetsState = {
    widgets: [widget('w1', 'Product updates')],
    loading: false,
    error: null,
    reload: vi.fn(),
  };
});
afterEach(() => vi.clearAllMocks());

describe('OverviewPage', () => {
  it('offers content creation when the user owns a widget', () => {
    renderPage({ w1: 'owner' });
    expect(
      screen.getAllByRole('button', { name: /Create Content|New Announcement/ }).length,
    ).toBeGreaterThan(0);
  });

  it('offers content creation when at least one widget is publishable (mixed roles)', () => {
    widgetsState = {
      ...widgetsState,
      widgets: [widget('w1', 'Product updates'), widget('w2', 'Release notes')],
    };
    renderPage({ w1: 'viewer', w2: 'announcement_manager' });
    expect(screen.getByRole('button', { name: '+ Create Content' })).toBeInTheDocument();
  });

  it('hides content creation when every widget is view-only', () => {
    renderPage({ w1: 'viewer' });
    expect(screen.queryByRole('button', { name: '+ Create Content' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'New Announcement' })).not.toBeInTheDocument();
  });

  it('directs users with no widgets to widget creation instead of content creation', () => {
    widgetsState = { ...widgetsState, widgets: [] };
    renderPage({});
    expect(screen.getByRole('button', { name: '+ New Widget' })).toBeInTheDocument();
    expect(
      screen.getAllByRole('button', { name: /Create a widget|Create your first widget/ }).length,
    ).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: '+ Create Content' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'New Announcement' })).not.toBeInTheDocument();
    // The first-run checklist and activity empty state both render.
    expect(screen.getByText('Get your first widget live')).toBeInTheDocument();
    expect(screen.getByText('No recent activity yet')).toBeInTheDocument();
  });
});
