import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AnalyticsDashboard } from './AnalyticsDashboard.js';
import type { AnalyticsSummary } from './metrics.js';

const summary: AnalyticsSummary = {
  totalViews: 1234,
  monthlyViews: 56,
  hasData: true,
  perWidget: [
    { widgetId: 'w1', widgetName: 'Product updates', views: 900 },
    { widgetId: 'w2', widgetName: 'Release notes', views: 334 },
  ],
};

function renderDashboard(props: Partial<Parameters<typeof AnalyticsDashboard>[0]> = {}) {
  return render(
    <MemoryRouter>
      <AnalyticsDashboard summary={summary} {...props} />
    </MemoryRouter>,
  );
}

describe('AnalyticsDashboard (shared by both placements)', () => {
  it('renders the headline metrics with grouped formatting', () => {
    renderDashboard();
    expect(screen.getByText('Total views')).toBeInTheDocument();
    expect(screen.getByText('1,234')).toBeInTheDocument();
    expect(screen.getByText('Monthly views')).toBeInTheDocument();
    expect(screen.getByText('56')).toBeInTheDocument();
  });

  it('renders a per-widget row per widget with its view count', () => {
    renderDashboard();
    expect(screen.getByText('Product updates')).toBeInTheDocument();
    expect(screen.getByText('900')).toBeInTheDocument();
    expect(screen.getByText('Release notes')).toBeInTheDocument();
    expect(screen.getByText('334')).toBeInTheDocument();
  });

  it('makes a standing, billing-safe disclaimer visible', () => {
    renderDashboard();
    expect(screen.getByText(/not by these dashboard figures/i)).toBeInTheDocument();
  });

  it('links widget names to their Analytics tab on the top-level page', () => {
    renderDashboard({ perWidgetLinks: true });
    const link = screen.getByRole('link', { name: 'Product updates' });
    expect(link).toHaveAttribute('href', '/widgets/w1/analytics');
  });

  it('renders widget names as plain text on the widget tab (no links)', () => {
    renderDashboard({ perWidgetLinks: false, perWidgetTitle: 'Widget views' });
    expect(screen.getByText('Widget views')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Product updates' })).not.toBeInTheDocument();
  });

  it('uses the busiest widget as the bar scale max', () => {
    renderDashboard();
    const top = screen
      .getByLabelText('Product updates: 900 views', { selector: 'meter' });
    expect(top).toHaveAttribute('max', '900');
    expect(within(top.closest('li') as HTMLElement).getByText('900')).toBeInTheDocument();
  });
});
