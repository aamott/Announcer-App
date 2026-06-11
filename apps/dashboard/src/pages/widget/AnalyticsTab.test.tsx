import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { ReactNode } from 'react';
import type { Role } from '@announceit/types';
import { withSession } from '../../test/session.js';
import type { AnalyticsState } from '../../analytics/useAnalytics.js';

// Controlled hook state, swapped per test.
let state: AnalyticsState;
vi.mock('../../analytics/useAnalytics.js', () => ({
  useAnalytics: () => state,
}));

const { AnalyticsTab } = await import('./AnalyticsTab.js');

function renderTab(role: Role = 'owner') {
  const ui: ReactNode = (
    <MemoryRouter>
      <AnalyticsTab />
    </MemoryRouter>
  );
  return render(<>{withSession(ui, { activeRole: role })}</>);
}

const withData: AnalyticsState = {
  summary: {
    totalViews: 8,
    monthlyViews: 3,
    hasData: true,
    perWidget: [{ widgetId: 'w1', widgetName: 'Product updates', views: 8 }],
  },
  loading: false,
  error: null,
  reload: vi.fn(),
};

beforeEach(() => {
  state = { summary: null, loading: false, error: null, reload: vi.fn() };
});
afterEach(() => vi.clearAllMocks());

describe('AnalyticsTab (widget-detail)', () => {
  it('shows a loading spinner while analytics load', () => {
    state = { ...state, loading: true };
    renderTab();
    expect(screen.getByLabelText('Loading analytics')).toBeInTheDocument();
  });

  it('shows the empty state when the widget has no views yet', () => {
    state = {
      ...state,
      summary: { totalViews: 0, monthlyViews: 0, perWidget: [], hasData: false },
    };
    renderTab();
    expect(screen.getByText('No analytics yet')).toBeInTheDocument();
  });

  it('renders the shared dashboard scoped to the widget (no links)', () => {
    state = withData;
    renderTab();
    expect(screen.getByText('Widget views')).toBeInTheDocument();
    expect(screen.getByText('Total views')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Product updates' })).not.toBeInTheDocument();
  });

  it('lets a viewer see analytics (viewers can view)', () => {
    state = withData;
    renderTab('viewer');
    expect(screen.getByText('Widget views')).toBeInTheDocument();
    expect(
      screen.queryByText('You do not have permission to view analytics.'),
    ).not.toBeInTheDocument();
  });
});
