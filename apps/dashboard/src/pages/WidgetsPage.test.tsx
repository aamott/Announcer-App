import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { Role } from '@announceit/types';
import type { ReactNode } from 'react';
import { withSession } from '../test/session.js';
import type { WidgetsListState } from '../widgets/useWidgets.js';

// Controlled hook state, swapped per test.
let listState: WidgetsListState;
vi.mock('../widgets/useWidgets.js', () => ({
  useWidgets: () => listState,
}));

const { WidgetsPage } = await import('./WidgetsPage.js');

function makeWidget(id: string, name: string, ownerId = '00000000-0000-0000-0000-000000000001') {
  return {
    id,
    ownerId,
    type: 'announcement' as const,
    name,
    config: { themeId: 'default', tokens: {}, customCss: null, maxItems: null },
    status: 'active' as const,
    deletedAt: null,
    firstServedAt: null,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  };
}

function renderPage(role: Role = 'owner', tier: 'free' | 'standard' | 'premium' = 'standard') {
  const ui: ReactNode = (
    <MemoryRouter>
      <WidgetsPage />
    </MemoryRouter>
  );
  return render(
    <>
      {withSession(ui, {
        activeRole: role,
        tier,
        widgetRoles: { w1: role, w2: role },
      })}
    </>,
  );
}

beforeEach(() => {
  listState = { widgets: [], loading: false, error: null, reload: vi.fn() };
});
afterEach(() => vi.clearAllMocks());

describe('WidgetsPage', () => {
  it('shows a loading spinner while widgets load', () => {
    listState = { widgets: [], loading: true, error: null, reload: vi.fn() };
    renderPage();
    expect(screen.getByLabelText('Loading widgets')).toBeInTheDocument();
  });

  it('shows the empty state when there are no widgets', () => {
    renderPage();
    expect(screen.getByText('No widgets yet')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Create your first widget' })).toBeEnabled();
  });

  it('renders a card per widget with the primary actions', () => {
    listState = {
      widgets: [makeWidget('w1', 'Product updates'), makeWidget('w2', 'Release notes')],
      loading: false,
      error: null,
      reload: vi.fn(),
    };
    renderPage();
    expect(screen.getByRole('article', { name: 'Product updates' })).toBeInTheDocument();
    expect(screen.getByRole('article', { name: 'Release notes' })).toBeInTheDocument();
    // Each card surfaces the two visible primary actions (UI-B action model);
    // secondary/destructive actions live behind a per-card kebab menu.
    expect(screen.getAllByRole('button', { name: 'Publish' })).toHaveLength(2);
    expect(screen.getAllByRole('button', { name: 'Design' })).toHaveLength(2);
    expect(screen.getAllByRole('button', { name: /Actions for/ })).toHaveLength(2);
  });

  it('surfaces an error state', () => {
    listState = { widgets: [], loading: false, error: 'boom', reload: vi.fn() };
    renderPage();
    expect(screen.getByText('boom')).toBeInTheDocument();
  });

  it('allows widget creation for a viewer-only collaborator (account-level action)', () => {
    // Creating your own widget is not a widget-scoped action: being a viewer on
    // somebody else's widget must not strip the ability to create your own.
    renderPage('viewer');
    expect(screen.getByRole('button', { name: '+ New Widget' })).toBeEnabled();
  });

  it('blocks creation and explains when at the tier widget cap', () => {
    // Free tier cap is 2 owned widgets.
    listState = {
      widgets: [makeWidget('w1', 'One'), makeWidget('w2', 'Two')],
      loading: false,
      error: null,
      reload: vi.fn(),
    };
    renderPage('owner', 'free');
    expect(screen.getByText(/reached the free plan limit of 2 widgets/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '+ New Widget' })).toBeDisabled();
  });
});
