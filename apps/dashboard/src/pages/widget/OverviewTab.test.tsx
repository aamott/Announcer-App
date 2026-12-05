import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { Outlet, RouterProvider, createMemoryRouter } from 'react-router-dom';
import type { Widget } from '@announceit/types';
import type { AnalyticsState } from '../../analytics/useAnalytics.js';
import type { WidgetState } from '../../widgets/useWidgets.js';

// Controlled hook state, swapped per test.
let analytics: AnalyticsState;
const writeText = vi.fn(async (_text: string) => undefined);

vi.mock('../../analytics/useAnalytics.js', () => ({
  useAnalytics: () => analytics,
}));

const { OverviewTab } = await import('./OverviewTab.js');

function makeWidget(firstServedAt: string | null = null): Widget {
  return {
    id: 'w1',
    ownerId: '00000000-0000-0000-0000-000000000001',
    type: 'announcement',
    name: 'Product updates',
    config: { themeId: 'default', tokens: {}, customCss: null, maxItems: null },
    status: 'active',
    deletedAt: null,
    firstServedAt,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-02-15T00:00:00Z',
  };
}

/** Renders OverviewTab inside a route that supplies the widget Outlet context. */
function renderOverview(widget: Widget | null) {
  const ctx: WidgetState = {
    widget,
    loading: false,
    error: widget ? null : 'boom',
    reload: vi.fn(),
    setWidget: vi.fn(),
  };
  const router = createMemoryRouter(
    [
      {
        path: '/widgets/:widgetId',
        element: <Outlet context={ctx} />,
        children: [{ path: 'overview', element: <OverviewTab /> }],
      },
    ],
    { initialEntries: ['/widgets/w1/overview'] },
  );
  return render(<RouterProvider router={router} />);
}

const withViews: AnalyticsState = {
  summary: { totalViews: 1234, monthlyViews: 56, perWidget: [], hasData: true },
  loading: false,
  error: null,
  reload: vi.fn(),
};

beforeEach(() => {
  analytics = { summary: null, loading: false, error: null, reload: vi.fn() };
  writeText.mockClear();
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText },
  });
});
afterEach(() => vi.clearAllMocks());

describe('OverviewTab', () => {
  it('renders the at-a-glance view stats from the analytics summary', () => {
    analytics = withViews;
    renderOverview(makeWidget());
    expect(screen.getByText('Total views')).toBeInTheDocument();
    expect(screen.getByText('1,234')).toBeInTheDocument();
    expect(screen.getByText('56')).toBeInTheDocument();
  });

  it('shows the identity recap when the shared widget is available', () => {
    renderOverview(makeWidget());
    expect(screen.getByText(/Last updated/)).toBeInTheDocument();
  });

  it('exposes embed status and quick links into the other sections', () => {
    renderOverview(makeWidget());
    expect(screen.getByText('Embed status')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Manage content' })).toHaveAttribute(
      'href',
      '/widgets/w1/content',
    );
    expect(screen.getByRole('link', { name: 'Customize design' })).toHaveAttribute(
      'href',
      '/widgets/w1/design',
    );
    expect(screen.getByRole('link', { name: 'Settings' })).toHaveAttribute(
      'href',
      '/widgets/w1/settings',
    );
  });

  it('copies the embed code from the embed card', async () => {
    renderOverview(makeWidget());
    fireEvent.click(screen.getByRole('button', { name: 'Copy embed code' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    expect(writeText.mock.calls[0]?.[0]).toContain('w1');
  });

  it('reports a never-served embed as not verified instead of ready', () => {
    renderOverview(makeWidget(null));
    expect(screen.getByText('Embed serve not verified yet')).toBeInTheDocument();
    expect(screen.getByText(/browser-originated embed request yet/)).toBeInTheDocument();
    expect(screen.queryByText(/ready to embed/)).not.toBeInTheDocument();
  });

  it('reports a served embed as verified with an accessible first-serve time', () => {
    const { container } = renderOverview(makeWidget('2026-02-01T12:30:00Z'));
    expect(screen.getByText('Embed serve verified')).toBeInTheDocument();
    expect(container.querySelector('time')).toHaveAttribute('dateTime', '2026-02-01T12:30:00Z');
  });

  it('degrades stats and hides the recap when the widget failed to load', () => {
    analytics = { ...analytics, error: 'nope' };
    renderOverview(null);
    // Stats fall back to an em dash; the tab still renders embed + links.
    expect(screen.getAllByText('—').length).toBeGreaterThan(0);
    expect(screen.queryByText(/Last updated/)).not.toBeInTheDocument();
    expect(screen.getByText('Embed status')).toBeInTheDocument();
  });
});
