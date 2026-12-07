import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { AnalyticsState } from '../analytics/useAnalytics.js';

// Controlled hook state, swapped per test.
let state: AnalyticsState;
vi.mock('../analytics/useAnalytics.js', () => ({
  useAnalytics: () => state,
}));

const { AnalyticsPage } = await import('./AnalyticsPage.js');

function renderPage(initialEntry = '/analytics') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <AnalyticsPage />
    </MemoryRouter>,
  );
}

const readyState: AnalyticsState = {
  events: [{ widgetId: 'w1', occurredAt: new Date().toISOString(), views: 30 }],
  widgets: [
    { id: 'w1', name: 'Product updates' },
    { id: 'w2', name: 'Zero widget' },
  ],
  loading: false,
  error: null,
  reload: vi.fn(),
};

beforeEach(() => {
  state = { events: [], widgets: [], loading: false, error: null, reload: vi.fn() };
});
afterEach(() => vi.clearAllMocks());

describe('AnalyticsPage', () => {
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

  it('shows the empty state when there are no widgets and no events', () => {
    renderPage();
    expect(screen.getByText('No analytics yet')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open widgets' })).toHaveAttribute('href', '/widgets');
  });

  it('defaults to the 30D range segment', () => {
    state = { ...readyState };
    renderPage();
    expect(screen.getByRole('radio', { name: '30D' })).toBeChecked();
    expect(screen.getByText('Views · last 30 days')).toBeInTheDocument();
  });

  it('honors the ?range= URL parameter', () => {
    state = { ...readyState };
    renderPage('/analytics?range=7d');
    expect(screen.getByRole('radio', { name: '7D' })).toBeChecked();
    expect(screen.getByText('Views · last 7 days')).toBeInTheDocument();
  });

  it('switches ranges through the segmented control', async () => {
    state = { ...readyState };
    renderPage();
    fireEvent.click(screen.getByRole('radio', { name: 'All' }));
    expect(screen.getByRole('radio', { name: 'All' })).toBeChecked();
    // All-time range: the chart heading uses the all-time phrasing.
    expect(screen.getAllByText(/all time/i).length).toBeGreaterThan(0);
  });

  it('renders per-widget rows including zero-view widgets', () => {
    state = { ...readyState };
    renderPage();
    expect(screen.getAllByText('Product updates').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Zero widget').length).toBeGreaterThan(0);
  });
});
