import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { ReactNode } from 'react';
import type { Role, Widget } from '@announceit/types';
import { withSession } from '../../test/session.js';
import type { WidgetState } from '../../widgets/useWidgets.js';

// Monaco is mocked so opening the dialog never loads the real editor.
vi.mock('@monaco-editor/react', () => ({
  default: ({ value }: { value: string }) => (
    <textarea aria-label="code editor" value={value} readOnly />
  ),
}));

let widgetState: WidgetState;
vi.mock('../../widgets/useWidgets.js', () => ({
  useWidget: () => widgetState,
}));

const updateWidgetConfig = vi.fn();
const renameWidget = vi.fn();
vi.mock('../../widgets/widgetsApi.js', () => ({
  updateWidgetConfig: (...args: unknown[]) => updateWidgetConfig(...args),
  renameWidget: (...args: unknown[]) => renameWidget(...args),
}));

const { DesignTab } = await import('./DesignTab.js');

function makeWidget(): Widget {
  return {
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
}

function renderTab(role: Role) {
  const ui: ReactNode = (
    <MemoryRouter>
      <DesignTab />
    </MemoryRouter>
  );
  return render(<>{withSession(ui, { activeRole: role })}</>);
}

beforeEach(() => {
  widgetState = {
    widget: makeWidget(),
    loading: false,
    error: null,
    reload: vi.fn(),
    setWidget: vi.fn(),
  };
});
afterEach(() => vi.clearAllMocks());

describe('DesignTab capability gating', () => {
  it('hides the Customize action from a viewer', () => {
    renderTab('viewer');
    expect(screen.queryByRole('button', { name: 'Customize' })).not.toBeInTheDocument();
    expect(screen.getByText(/do not have permission/i)).toBeInTheDocument();
  });

  it('hides the Customize action from an announcement manager', () => {
    renderTab('announcement_manager');
    expect(screen.queryByRole('button', { name: 'Customize' })).not.toBeInTheDocument();
  });

  it('lets an editor open the designer modal', () => {
    renderTab('editor');
    const customize = screen.getByRole('button', { name: 'Customize' });
    expect(customize).toBeInTheDocument();
    fireEvent.click(customize);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('lets an owner open the designer modal', () => {
    renderTab('owner');
    fireEvent.click(screen.getByRole('button', { name: 'Customize' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});
