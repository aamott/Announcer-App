import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { ReactNode } from 'react';
import type { Role, Widget } from '@announceit/types';
import { withSession } from '../../test/session.js';
import type { WidgetState } from '../../widgets/useWidgets.js';

let widgetState: WidgetState;

vi.mock('../../widgets/useWidgets.js', () => ({
  useWidget: () => widgetState,
}));

const { WidgetDetailLayout } = await import('./WidgetDetailLayout.js');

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

function renderLayout(role: Role) {
  const ui: ReactNode = (
    <MemoryRouter initialEntries={['/widgets/w1/overview']}>
      <Routes>
        <Route path="/widgets/:widgetId/*" element={<WidgetDetailLayout />} />
      </Routes>
    </MemoryRouter>
  );
  return render(
    <>
      {withSession(ui, {
        activeRole: role,
        widgetRoles: { w1: role },
      })}
    </>,
  );
}

beforeEach(() => {
  widgetState = { widget, loading: false, error: null, reload: vi.fn(), setWidget: vi.fn() };
});
afterEach(() => vi.clearAllMocks());

describe('WidgetDetailLayout permission gates', () => {
  it.each([
    ['owner', true, true],
    ['editor', true, true],
    ['announcement_manager', true, false],
    ['viewer', false, false],
  ] as const)('shows correct header actions to %s', (role, canPublish, canDesign) => {
    const { container } = renderLayout(role);
    const header = container.querySelector('header');
    expect(header).not.toBeNull();
    const actions = within(header as HTMLElement);

    expect(screen.getByRole('heading', { name: 'Product updates' })).toBeInTheDocument();
    expect(actions.queryByRole('link', { name: 'Publish' }) !== null).toBe(canPublish);
    expect(actions.queryByRole('link', { name: 'Design' }) !== null).toBe(canDesign);
    // Copying embed code is non-mutating and remains available to every member.
    expect(actions.getByRole('button', { name: 'Copy embed' })).toBeInTheDocument();
  });
});
