import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { Announcement, Role, Widget } from '@announceit/types';
import type { ReactNode } from 'react';
import { withSession } from '../test/session.js';
import type { WidgetsListState } from '../widgets/useWidgets.js';
import type { AnnouncementsListState } from '../content/useAnnouncements.js';

// Controlled hook state, swapped per test.
let widgetsState: WidgetsListState;
let listState: AnnouncementsListState;
let billingBlocked = false;
let allowanceBlocked = false;

vi.mock('../widgets/useWidgets.js', () => ({
  useWidgets: () => widgetsState,
}));
vi.mock('../content/useAnnouncements.js', () => ({
  useAnnouncements: () => listState,
}));
vi.mock('../widgets/useWidgetViews.js', () => ({
  useWidgetViews: () => ({ viewsByWidgetId: new Map(), status: 'ready' }),
}));
vi.mock('../api/billing.js', () => ({
  useBillingStatus: () => ({
    status: billingBlocked
      ? {
          viewsThisPeriod: 100,
          accruedCents: 500,
          spendingCapCents: 500,
          spending: {
            state: allowanceBlocked ? 'ok' : 'capped',
            billableUsageBlocked: !allowanceBlocked,
            capFraction: allowanceBlocked ? 0.5 : 1,
          },
          servingRestriction: {
            allowanceExhausted: allowanceBlocked,
            allowanceRestricted: allowanceBlocked,
            spendingCapBlocked: !allowanceBlocked,
            billableUsageBlocked: true,
          },
        }
      : null,
    loading: false,
    error: null,
    reload: vi.fn(),
    apply: vi.fn(),
  }),
}));
vi.mock('../widgets/widgetsApi.js', () => ({
  createWidget: vi.fn(),
}));

const { OverviewPage } = await import('./OverviewPage.js');

function widget(id: string, name: string, firstServedAt: string | null = null): Widget {
  return {
    id,
    ownerId: '00000000-0000-0000-0000-000000000001',
    type: 'announcement',
    name,
    config: { themeId: 'default', tokens: {}, customCss: null, maxItems: null },
    status: 'active',
    deletedAt: null,
    firstServedAt,
    createdAt: '2025-01-01T00:00:00Z',
    updatedAt: '2025-01-01T00:00:00Z',
  };
}

function announcement(
  id: string,
  widgetId: string,
  title: string,
  published: boolean,
  updatedAt = '2026-02-10T12:00:00Z',
): Announcement {
  return {
    id,
    widgetId,
    title,
    content: `${title} body`,
    published,
    startsAt: null,
    endsAt: null,
    sortOrder: 0,
    createdAt: '2025-01-01T00:00:00Z',
    updatedAt,
  };
}

function renderPage(widgetRoles: Readonly<Record<string, Role>> = { w1: 'owner' }) {
  const ui: ReactNode = (
    <MemoryRouter>
      <OverviewPage />
    </MemoryRouter>
  );
  return render(<>{withSession(ui, { widgetRoles })}</>);
}

/** An activated account: verified widget + published content. */
function useEstablishedAccount() {
  widgetsState = {
    widgets: [widget('w1', 'Product updates', '2026-02-01T12:00:00Z')],
    loading: false,
    error: null,
    reload: vi.fn(),
  };
  listState = {
    announcements: [announcement('a1', 'w1', 'Welcome back', true)],
    loading: false,
    error: null,
    reload: vi.fn(),
  };
}

beforeEach(() => {
  window.localStorage.clear();
  billingBlocked = false;
  allowanceBlocked = false;
  widgetsState = {
    widgets: [widget('w1', 'Product updates')],
    loading: false,
    error: null,
    reload: vi.fn(),
  };
  listState = { announcements: [], loading: false, error: null, reload: vi.fn() };
});
afterEach(() => vi.clearAllMocks());

describe('OverviewPage first-run', () => {
  it('renders the activation checklist as the entire page while activation is incomplete', () => {
    renderPage();

    expect(screen.getByText(/get .* live/i)).toBeInTheDocument();
    // No established-account surfaces leak into first-run.
    expect(screen.queryByText('Needs attention')).not.toBeInTheDocument();
    expect(screen.queryByText('Recently edited')).not.toBeInTheDocument();
    expect(screen.queryByText('This month')).not.toBeInTheDocument();
  });

  it('renders the inline zero-state creation form when there are no widgets', () => {
    widgetsState = { ...widgetsState, widgets: [] };
    renderPage({});

    expect(screen.getByLabelText('What should we call it?')).toBeInTheDocument();
  });

  it('never shows a never-served alarm during first-run activation', () => {
    // The widget is old enough to trip the attention threshold, but first-run
    // owns installation guidance — crying wolf here would duplicate it.
    renderPage();

    expect(screen.queryByText(/has never served content/)).not.toBeInTheDocument();
  });
});

describe('OverviewPage established', () => {
  it('shows the positive all-clear line instead of a void when nothing needs attention', () => {
    useEstablishedAccount();
    renderPage();

    expect(screen.getByText('Everything is live and serving.')).toBeInTheDocument();
    expect(screen.queryByText('Needs attention')).not.toBeInTheDocument();
  });

  it('surfaces recently edited content and the compact usage panel', () => {
    useEstablishedAccount();
    renderPage();

    expect(screen.getByText('Recently edited')).toBeInTheDocument();
    expect(screen.getByText('Welcome back')).toBeInTheDocument();
    expect(screen.getByText('This month')).toBeInTheDocument();
    expect(screen.getByText(/informational/)).toBeInTheDocument();
  });

  it('raises a never-served activation blocker for a second unserved widget', () => {
    useEstablishedAccount();
    widgetsState = {
      ...widgetsState,
      widgets: [
        widget('w1', 'Product updates', '2026-02-01T12:00:00Z'),
        widget('w2', 'Release notes'),
      ],
    };
    renderPage({ w1: 'owner', w2: 'owner' });

    expect(screen.getByText('Needs attention')).toBeInTheDocument();
    expect(screen.getByText('Release notes has never served content')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Finish setup' })).toHaveAttribute(
      'href',
      '/widgets/w2/setup',
    );
  });

  it('aggregates stale drafts into one item deep-linking to the draft filter', () => {
    useEstablishedAccount();
    listState = {
      ...listState,
      announcements: [
        announcement('a1', 'w1', 'Welcome back', true),
        announcement('a2', 'w1', 'Half-written promo', false, '2020-01-01T00:00:00Z'),
      ],
    };
    renderPage();

    expect(screen.getByText(/draft has been waiting/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Review draft' })).toHaveAttribute(
      'href',
      '/content?status=draft',
    );
  });

  it('does not alarm about fresh drafts below the staleness threshold', () => {
    useEstablishedAccount();
    listState = {
      ...listState,
      announcements: [
        announcement('a1', 'w1', 'Welcome back', true),
        announcement('a2', 'w1', 'Fresh draft', false, new Date().toISOString()),
      ],
    };
    renderPage();

    expect(screen.queryByText(/draft has been waiting|drafts waiting/)).not.toBeInTheDocument();
    expect(screen.getByText('Everything is live and serving.')).toBeInTheDocument();
  });

  it('fails open on billing: no cap alarm without billing data, alarm when capped', () => {
    useEstablishedAccount();
    const { unmount } = renderPage();
    expect(screen.queryByText(/spending cap reached/)).not.toBeInTheDocument();
    unmount();

    billingBlocked = true;
    renderPage();
    expect(screen.getByText(/spending cap reached/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Raise cap' })).toHaveAttribute('href', '/billing');
  });

  it('names the view allowance when that boundary hides widgets', () => {
    useEstablishedAccount();
    billingBlocked = true;
    allowanceBlocked = true;
    renderPage();

    expect(screen.getByText(/monthly view allowance reached/)).toBeInTheDocument();
    expect(screen.queryByText(/spending cap reached/)).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Raise cap' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Review billing' })).toHaveAttribute(
      'href',
      '/billing',
    );
  });

  it('collapses attention overflow past four items into a count', () => {
    useEstablishedAccount();
    widgetsState = {
      ...widgetsState,
      widgets: [
        widget('w1', 'Product updates', '2026-02-01T12:00:00Z'),
        widget('w2', 'Two'),
        widget('w3', 'Three'),
        widget('w4', 'Four'),
        widget('w5', 'Five'),
        widget('w6', 'Six'),
      ],
    };
    renderPage({ w1: 'owner', w2: 'owner', w3: 'owner', w4: 'owner', w5: 'owner', w6: 'owner' });

    expect(screen.getByText(/\+1 more item/)).toBeInTheDocument();
  });

  it('hides the create action from viewer-only accounts (hide, never disable)', () => {
    useEstablishedAccount();
    renderPage({ w1: 'viewer' });

    expect(screen.queryByRole('button', { name: /create/i })).not.toBeInTheDocument();
  });

  it('shows the create action when any widget is publishable', () => {
    useEstablishedAccount();
    renderPage({ w1: 'announcement_manager' });

    expect(screen.getByRole('button', { name: '+ Create' })).toBeInTheDocument();
  });
});
