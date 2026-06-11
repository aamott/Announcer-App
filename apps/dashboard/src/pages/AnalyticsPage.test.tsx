import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { AnalyticsState } from '../analytics/useAnalytics.js';

// Controlled hook state, swapped per test (mirrors the WidgetsPage test setup).
let state: AnalyticsState;
vi.mock('../analytics/useAnalytics.js', () => ({
  useAnalytics: () => state,
}));

const { AnalyticsPage } = await import('./AnalyticsPage.js');

function renderPage() {
  return render(
    <MemoryRouter>
      <AnalyticsPage />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  state = { summary: null, loading: false, error: null, reload: vi.fn() };
});
afterEach(() => vi.clearAllMocks());

describe('AnalyticsPage (top-level)', () => {
  it('shows a loading spinner while analytics load', () => {
    state = { ...state, loading: true };
    renderPage();
    expect(screen.getByLabelText('Loading analytics')).toBeInTheDocument();
  });

  it('surfaces an error state', () => {
    state = { ...state, error: 'boom' };
    renderPage();
    expect(screen.getByText('boom')).toBeInTheDocument();
  });

  it('shows the empty state when no usage has been recorded', () => {
    state = {
      ...state,
      summary: { totalViews: 0, monthlyViews: 0, perWidget: [], hasData: false },
    };
    renderPage();
    expect(screen.getByText('No analytics data yet')).toBeInTheDocument();
  });

  it('renders the shared dashboard with account-wide metrics and widget links', () => {
    state = {
      ...state,
      summary: {
        totalViews: 42,
        monthlyViews: 9,
        hasData: true,
        perWidget: [{ widgetId: 'w1', widgetName: 'Product updates', views: 30 }],
      },
    };
    renderPage();
    expect(screen.getByText('Total views')).toBeInTheDocument();
    expect(screen.getByText('42')).toBeInTheDocument();
    expect(screen.getByText('Views by widget')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Product updates' })).toHaveAttribute(
      'href',
      '/widgets/w1/analytics',
    );
  });
});
