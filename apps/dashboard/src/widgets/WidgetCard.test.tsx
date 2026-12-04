import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { ReactNode } from 'react';
import type { Role, Widget } from '@announceit/types';
import { withSession } from '../test/session.js';
import { WidgetCard } from './WidgetCard.js';

function makeWidget(name: string): Widget {
  return {
    id: 'w1',
    ownerId: '00000000-0000-0000-0000-000000000001',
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

const LONG_NAME =
  'Main Website Announcements for the Downtown Summer Events Program and Emergency Weather Updates';

function renderCard(
  overrides: {
    widget?: Widget;
    role?: Role;
    onClone?: (w: Widget) => void;
    onDelete?: (w: Widget) => void;
    onLifecycle?: (w: Widget, action: 'activate' | 'draft' | 'archive' | 'delete') => void;
  } = {},
) {
  const widget = overrides.widget ?? makeWidget('Product updates');
  const onClone = overrides.onClone ?? vi.fn();
  const onDelete = overrides.onDelete ?? vi.fn();
  const onLifecycle = overrides.onLifecycle ?? vi.fn();
  const ui: ReactNode = (
    <MemoryRouter>
      <WidgetCard widget={widget} onClone={onClone} onDelete={onDelete} onLifecycle={onLifecycle} />
    </MemoryRouter>
  );
  const role = overrides.role ?? 'owner';
  render(
    <>
      {withSession(ui, {
        activeRole: role,
        widgetRoles: { [widget.id]: role },
      })}
    </>,
  );
  return { widget, onClone, onDelete };
}

/** Opens the per-card kebab menu and returns its menu element. */
function openMenu(name = 'Product updates'): HTMLElement {
  fireEvent.click(screen.getByRole('button', { name: `Actions for ${name}` }));
  return screen.getByRole('menu', { name: `Actions for ${name}` });
}

beforeEach(() => {
  Object.assign(navigator, {
    clipboard: { writeText: vi.fn().mockResolvedValue(undefined) },
  });
});
afterEach(() => vi.clearAllMocks());

describe('WidgetCard', () => {
  it('shows Publish and Design as the visible primary actions', () => {
    renderCard();
    const publish = screen.getByRole('link', { name: 'Publish' });
    const design = screen.getByRole('link', { name: 'Design' });
    expect(publish).toHaveAttribute('href', '/widgets/w1/content');
    expect(design).toHaveAttribute('href', '/widgets/w1/design');
  });

  it('keeps secondary actions in the kebab menu (hidden until opened)', () => {
    renderCard();
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();

    const menu = openMenu();
    expect(within(menu).getByRole('menuitem', { name: 'Clone' })).toBeInTheDocument();
    expect(within(menu).getByRole('menuitem', { name: 'Copy embed code' })).toBeInTheDocument();
    expect(within(menu).getByRole('menuitem', { name: 'Sharing' })).toHaveAttribute(
      'href',
      '/widgets/w1/sharing',
    );
    expect(within(menu).getByRole('menuitem', { name: 'Settings' })).toHaveAttribute(
      'href',
      '/widgets/w1/settings',
    );
    expect(within(menu).getByRole('button', { name: 'Delete' })).toBeInTheDocument();
  });

  it('invokes onClone from the kebab menu', () => {
    const onClone = vi.fn();
    const { widget } = renderCard({ onClone });
    fireEvent.click(within(openMenu()).getByRole('menuitem', { name: 'Clone' }));
    expect(onClone).toHaveBeenCalledWith(widget);
  });

  it('copies the embed snippet to the clipboard', async () => {
    renderCard();
    fireEvent.click(within(openMenu()).getByRole('menuitem', { name: 'Copy embed code' }));
    await waitFor(() => expect(navigator.clipboard.writeText).toHaveBeenCalledTimes(1));
    expect(vi.mocked(navigator.clipboard.writeText).mock.calls[0]?.[0]).toContain('/embed/w1.js');
  });

  it('confirms before deleting and then calls onDelete', () => {
    const onDelete = vi.fn();
    const { widget } = renderCard({ onDelete });
    const menu = openMenu();
    fireEvent.click(within(menu).getByRole('button', { name: 'Delete' }));
    // Two-step confirmation: onDelete only fires after the confirm button.
    expect(onDelete).not.toHaveBeenCalled();
    fireEvent.click(within(menu).getByRole('button', { name: 'Delete widget' }));
    expect(onDelete).toHaveBeenCalledWith(widget);
  });

  it('offers archive for active widgets and restore for archived ones', () => {
    const onLifecycle = vi.fn();
    const { widget } = renderCard({ onLifecycle });
    fireEvent.click(within(openMenu()).getByRole('menuitem', { name: 'Archive' }));
    expect(onLifecycle).toHaveBeenCalledWith(widget, 'archive');
  });

  it('restores an archived widget from the kebab menu and badges its status', () => {
    const onLifecycle = vi.fn();
    const archived = { ...makeWidget('Product updates'), status: 'archived' as const };
    renderCard({ onLifecycle, widget: archived });
    expect(screen.getByText('archived')).toBeInTheDocument();
    fireEvent.click(within(openMenu()).getByRole('menuitem', { name: 'Restore' }));
    expect(onLifecycle).toHaveBeenCalledWith(archived, 'activate');
  });

  it('uses accurate soft-delete copy in the delete confirmation', () => {
    renderCard();
    const menu = openMenu();
    fireEvent.click(within(menu).getByRole('button', { name: 'Delete' }));
    expect(within(menu).getByText(/stop rendering this widget/i)).toBeInTheDocument();
    expect(within(menu).queryByText(/permanently removes/i)).not.toBeInTheDocument();
  });

  it('hides mutating actions for a viewer (role gating)', () => {
    renderCard({ role: 'viewer' });
    expect(screen.queryByRole('link', { name: 'Publish' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Design' })).not.toBeInTheDocument();
    const menu = openMenu();
    expect(within(menu).queryByRole('menuitem', { name: 'Clone' })).not.toBeInTheDocument();
    expect(within(menu).queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
    // Non-mutating actions remain available.
    expect(within(menu).getByRole('menuitem', { name: 'Copy embed code' })).toBeInTheDocument();
    expect(within(menu).getByRole('menuitem', { name: 'Settings' })).toBeInTheDocument();
  });

  it('shows publishing, but not design or owner actions, to an announcement manager', () => {
    renderCard({ role: 'announcement_manager' });
    expect(screen.getByRole('link', { name: 'Publish' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Design' })).not.toBeInTheDocument();
    const menu = openMenu();
    expect(within(menu).queryByRole('menuitem', { name: 'Clone' })).not.toBeInTheDocument();
    expect(within(menu).queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
  });

  it('shows publishing and design, but not owner actions, to an editor', () => {
    renderCard({ role: 'editor' });
    expect(screen.getByRole('link', { name: 'Publish' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Design' })).toBeInTheDocument();
    const menu = openMenu();
    expect(within(menu).getByRole('menuitem', { name: 'Clone' })).toBeInTheDocument();
    expect(within(menu).queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
  });

  it('stays usable with a very long widget name', () => {
    renderCard({ widget: makeWidget(LONG_NAME) });
    expect(screen.getByRole('article', { name: LONG_NAME })).toBeInTheDocument();
    // Primary actions and the overflow menu remain reachable.
    expect(screen.getByRole('link', { name: 'Publish' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Design' })).toBeInTheDocument();
    const menu = openMenu(LONG_NAME);
    expect(within(menu).getByRole('menuitem', { name: 'Settings' })).toBeInTheDocument();
  });
});
