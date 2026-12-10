/**
 * WidgetDesignPage route composition tests: the page resolves the widget-scoped
 * role and passes an honest edit/read-only boundary into the routed designer.
 * Designer interactions themselves are covered in `WidgetDesigner.test.tsx`.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { Role, Widget, WidgetConfig } from '@announceit/types';
import { withSession } from '../../test/session.js';
import type { WidgetState } from '../../widgets/useWidgets.js';

let widgetState: WidgetState;
vi.mock('../../widgets/useWidgets.js', () => ({
  useWidget: () => widgetState,
}));

const updateWidgetConfigMock = vi.fn();
vi.mock('../../widgets/widgetsApi.js', () => ({
  updateWidgetConfig: (...args: unknown[]) => updateWidgetConfigMock(...args),
}));

let designerProps: {
  readonly canEdit: boolean;
  readonly onSave: (config: WidgetConfig) => Promise<WidgetConfig>;
} | null = null;
vi.mock('../../widgets/designer/WidgetDesigner.js', () => ({
  WidgetDesigner: (props: {
    readonly canEdit: boolean;
    readonly onSave: (config: WidgetConfig) => Promise<WidgetConfig>;
  }) => {
    designerProps = props;
    return (
      <div>
        <span>{props.canEdit ? 'designer editable' : 'designer read-only'}</span>
        <button
          type="button"
          onClick={() =>
            void props.onSave({
              themeId: 'midnight',
              tokens: {},
              customCss: null,
              maxItems: 3,
              restrictedMessage: 'Closed',
            })
          }
        >
          invoke save
        </button>
      </div>
    );
  },
}));

const { WidgetDesignPage } = await import('./WidgetDesignPage.js');

function makeWidget(): Widget {
  return {
    id: 'w1',
    ownerId: 'u1',
    type: 'announcement',
    name: 'Homepage bar',
    config: {
      themeId: 'default',
      tokens: {},
      customCss: null,
      maxItems: 3,
      restrictedMessage: 'Closed',
    },
    status: 'active',
    deletedAt: null,
    firstServedAt: '2026-01-01T00:00:00Z',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  };
}

function renderPage(role: Role) {
  render(
    withSession(
      <MemoryRouter initialEntries={['/widgets/w1/design']}>
        <Routes>
          <Route path="/widgets/:widgetId/design" element={<WidgetDesignPage />} />
        </Routes>
      </MemoryRouter>,
      { widgetRoles: { w1: role } },
    ),
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  designerProps = null;
  widgetState = {
    widget: makeWidget(),
    loading: false,
    error: null,
    reload: vi.fn(),
    refresh: vi.fn(),
    setWidget: vi.fn(),
  };
  updateWidgetConfigMock.mockImplementation(async (_id: string, config: WidgetConfig) => ({
    ...makeWidget(),
    config,
  }));
});

describe('WidgetDesignPage', () => {
  it('enables editing for a widget owner', () => {
    renderPage('owner');
    expect(screen.getByText('designer editable')).toBeInTheDocument();
  });

  it('keeps a working read-only deep link for an announcement manager', () => {
    renderPage('announcement_manager');
    expect(screen.getByText('designer read-only')).toBeInTheDocument();
    expect(screen.queryByText(/not found/i)).not.toBeInTheDocument();
  });

  it('persists design through the optimistic config path and refreshes widget state', async () => {
    renderPage('owner');
    fireEvent.click(screen.getByRole('button', { name: 'invoke save' }));

    await waitFor(() => expect(updateWidgetConfigMock).toHaveBeenCalledTimes(1));
    expect(updateWidgetConfigMock).toHaveBeenCalledWith(
      'w1',
      expect.objectContaining({ themeId: 'midnight', maxItems: 3 }),
      makeWidget().config,
    );
    expect(widgetState.setWidget).toHaveBeenCalledWith(
      expect.objectContaining({ config: expect.objectContaining({ themeId: 'midnight' }) }),
    );
    expect(designerProps?.canEdit).toBe(true);
  });
});
