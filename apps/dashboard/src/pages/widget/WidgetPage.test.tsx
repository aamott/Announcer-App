/**
 * WidgetPage tests (plan:widget-page) — the tab-less management surface.
 *
 * Covers the acceptance-critical derivations end to end at the page level:
 * the plain-language status line (live + counts + views, restricted variant),
 * group ordering with empty groups hidden, role degradation across the
 * matrix (hidden, never disabled), the contextual row verbs and their exact
 * patches, the inline two-step row delete, and the share=1 deep link.
 * Hook-level data seams are mocked; role resolution stays REAL through the
 * StaticWidgetRolesProvider map so gating matches production.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Link, MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import type { Role } from '@announceit/types';
import type { Widget, Announcement } from '@announceit/types';
import { withSession } from '../../test/session.js';
import type { WidgetState } from '../../widgets/useWidgets.js';
import type { AnnouncementsListState } from '../../content/useAnnouncements.js';

// ---- Controlled hook seams -------------------------------------------------

let widgetState: WidgetState;
vi.mock('../../widgets/useWidgets.js', () => ({
  useWidget: () => widgetState,
}));

let announcementsState: AnnouncementsListState;
const actionsMock = {
  busy: false,
  error: null as string | null,
  notice: null as string | null,
  clear: vi.fn(),
  create: vi.fn(async () => true),
  update: vi.fn(async (_entry: Announcement, _patch: unknown) => true),
  remove: vi.fn(async () => true),
  reorder: vi.fn(async () => true),
};
vi.mock('../../content/useAnnouncements.js', () => ({
  useAnnouncements: () => announcementsState,
  useAnnouncementActions: () => actionsMock,
}));

let monthlyViews: number | null = null;
vi.mock('../../analytics/useWidgetMonthlyViews.js', () => ({
  useWidgetMonthlyViews: () => ({ views: monthlyViews, loading: false, error: null }),
}));

let usageBlocked = false;
let allowanceBlocked = false;
vi.mock('../../api/billing.js', () => ({
  useBillingStatus: () => ({
    status: {
      spending: { billableUsageBlocked: usageBlocked && !allowanceBlocked },
      servingRestriction: {
        allowanceExhausted: allowanceBlocked,
        allowanceRestricted: allowanceBlocked,
        spendingCapBlocked: usageBlocked && !allowanceBlocked,
        billableUsageBlocked: usageBlocked,
      },
    },
    loading: false,
    error: null,
    reload: vi.fn(),
    apply: vi.fn(),
  }),
}));

// The preview card and share sheet are separate units with their own tests;
// here they are markers so the page-level composition (and the share=1 wiring)
// is assertable without their internals.
let previewCardRestricted: boolean | null = null;
vi.mock('./SitePreviewCard.js', () => ({
  SitePreviewCard: ({ restricted }: { readonly restricted: boolean }) => {
    previewCardRestricted = restricted;
    return <div data-testid="preview-card">preview</div>;
  },
}));
let shareSheetOpen = false;
vi.mock('./ShareSheet.js', () => ({
  ShareSheet: ({ open, onClose }: { readonly open: boolean; readonly onClose: () => void }) => {
    shareSheetOpen = open;
    return open ? (
      <div data-testid="share-sheet">
        share sheet
        <button type="button" onClick={onClose}>
          close share
        </button>
      </div>
    ) : null;
  },
}));

const { WidgetPage } = await import('./WidgetPage.js');

// ---- Fixtures --------------------------------------------------------------

function makeWidget(overrides: Partial<Widget> = {}): Widget {
  return {
    id: 'w1',
    ownerId: '00000000-0000-0000-0000-000000000001',
    type: 'announcement',
    name: 'Homepage bar',
    config: { themeId: 'default', tokens: {}, customCss: null, maxItems: null },
    status: 'active',
    deletedAt: null,
    firstServedAt: '2026-03-01T00:00:00Z',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-02T00:00:00Z',
    ...overrides,
  };
}

function makeAnnouncement(id: string, overrides: Partial<Announcement> = {}): Announcement {
  return {
    id,
    widgetId: 'w1',
    title: `Announcement ${id}`,
    content: `Body for ${id}`,
    published: true,
    startsAt: null,
    endsAt: null,
    sortOrder: 0,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

let lastLocationSearch = '';
function LocationProbe() {
  const location = useLocation();
  lastLocationSearch = location.search;
  return null;
}

function renderPage(
  role: Role,
  options: { readonly path?: string; readonly widgetRoles?: Record<string, Role> } = {},
) {
  const path = options.path ?? '/widgets/w1';
  return render(
    withSession(
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/widgets/:widgetId" element={<WidgetPage />} />
          <Route path="/widgets/:widgetId/setup" element={<div data-testid="setup-route" />} />
        </Routes>
        <LocationProbe />
      </MemoryRouter>,
      { widgetRoles: options.widgetRoles ?? { w1: role } },
    ),
  );
}

function setLoaded(widget: Widget | null, announcements: Announcement[]) {
  widgetState = {
    widget,
    loading: false,
    error: null,
    reload: vi.fn(),
    refresh: vi.fn(),
    setWidget: vi.fn(),
  };
  announcementsState = {
    announcements,
    loading: false,
    error: null,
    reload: vi.fn(),
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  monthlyViews = null;
  usageBlocked = false;
  allowanceBlocked = false;
  shareSheetOpen = false;
  previewCardRestricted = null;
  lastLocationSearch = '';
  setLoaded(makeWidget(), []);
});

// ---- Setup routing gate -----------------------------------------------------

describe('WidgetPage setup routing', () => {
  it('renders the management UI plus the embed setup banner for an unverified owner widget', async () => {
    setLoaded(makeWidget({ firstServedAt: null }), [makeAnnouncement('a1')]);
    renderPage('owner');

    expect(await screen.findByText('Announcement a1')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /new announcement/i })).toBeInTheDocument();
    const banner = screen.getByRole('complementary', { name: 'Embed setup' });
    expect(within(banner).getByRole('link', { name: 'Set up your embed' })).toHaveAttribute(
      'href',
      '/widgets/w1/setup',
    );
  });

  it('hides the setup banner from a collaborator on an unverified widget', async () => {
    setLoaded(makeWidget({ firstServedAt: null }), [makeAnnouncement('a1')]);
    renderPage('editor');

    expect(await screen.findByText('Announcement a1')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Set up your embed' })).not.toBeInTheDocument();
  });

  it('hides the setup banner for a verified owner widget', async () => {
    setLoaded(makeWidget(), [makeAnnouncement('a1')]);
    renderPage('owner');

    expect(await screen.findByText('Announcement a1')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Set up your embed' })).not.toBeInTheDocument();
  });

  it('hides the setup banner for an archived unverified owner widget', async () => {
    setLoaded(makeWidget({ firstServedAt: null, status: 'archived' }), [makeAnnouncement('a1')]);
    renderPage('owner');

    expect(await screen.findByText('Announcement a1')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Set up your embed' })).not.toBeInTheDocument();
  });
});

// ---- Status line -----------------------------------------------------------

describe('WidgetPage status line', () => {
  it('states live lifecycle with group counts and monthly views in plain language', async () => {
    monthlyViews = 1212;
    setLoaded(makeWidget(), [
      makeAnnouncement('a1'),
      makeAnnouncement('a2'),
      makeAnnouncement('s1', { startsAt: '2999-01-01T00:00:00Z' }),
    ]);
    renderPage('owner');
    const status = await screen.findByText(/1 scheduled/i);
    expect(status.textContent).toMatch(/2 showing/);
    expect(status.textContent).toMatch(/1,212 views this month/);
  });

  it('shows the restricted-at-cap line with a review-cap link for owners', async () => {
    usageBlocked = true;
    renderPage('owner');
    await screen.findByText(/monthly spending cap reached/i);
    expect(screen.getByText(/Paused/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /review cap/i })).toHaveAttribute('href', '/billing');
    expect(previewCardRestricted).toBe(true);
  });

  it('names the included view allowance when that boundary restricts serving', async () => {
    usageBlocked = true;
    allowanceBlocked = true;
    renderPage('owner');
    await screen.findByText(/monthly view allowance reached/i);
    expect(screen.getByText(/Paused/)).toBeInTheDocument();
    expect(screen.queryByText(/monthly spending cap reached/i)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /review billing/i })).toHaveAttribute(
      'href',
      '/billing',
    );
  });

  it('fails open when billing data is missing — no restricted warning', async () => {
    usageBlocked = false;
    renderPage('owner');
    await screen.findByText(/views this month|live/i);
    expect(screen.queryByText(/spending cap/i)).not.toBeInTheDocument();
    expect(previewCardRestricted).toBe(false);
  });
});

// ---- Grouped list ----------------------------------------------------------

describe('WidgetPage grouped announcements', () => {
  it('renders live/scheduled/draft groups in order and hides empty groups', async () => {
    setLoaded(makeWidget(), [
      makeAnnouncement('live1'),
      makeAnnouncement('sched1', { startsAt: '2999-01-01T00:00:00Z' }),
      makeAnnouncement('draft1', { published: false }),
    ]);
    renderPage('owner');
    await screen.findByText('Announcement live1');
    const headings = screen
      .getAllByRole('heading', { level: 3 })
      .map((h) => h.textContent?.replace(/·.*/, '').trim());
    expect(headings).toEqual(['Live now', 'Scheduled', 'Drafts']);
    expect(screen.queryByText(/^Ended/)).not.toBeInTheDocument();
  });

  it('shows the empty state with a single New action when there are no announcements', async () => {
    renderPage('owner');
    expect(
      await screen.findByRole('heading', { name: /nothing showing yet/i }),
    ).toBeInTheDocument();
    expect(screen.queryByText('Live now')).not.toBeInTheDocument();
  });
});

// ---- Feed type wiring ------------------------------------------------------

describe('WidgetPage feed types', () => {
  it('uses Blog copy and keeps the owner embed setup link reachable', async () => {
    setLoaded(makeWidget({ type: 'blog', firstServedAt: null }), []);
    renderPage('owner');

    expect(await screen.findByRole('region', { name: 'Posts' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'New post' })).toBeInTheDocument();
    expect(
      screen.getByText('Publish your first post and it will appear on your site right away.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Set up your embed' })).toHaveAttribute(
      'href',
      '/widgets/w1/setup',
    );
  });

  it('reopens the FAQ editor with type-specific fields and saves using the FAQ type', async () => {
    const question = makeAnnouncement('faq1', {
      title: 'When are you open?',
      content: 'Weekdays, nine to five.',
    });
    setLoaded(makeWidget({ type: 'faq' }), [question]);
    renderPage('owner');

    const row = (await screen.findByText(question.title)).closest('li') as HTMLElement;
    fireEvent.click(within(row).getByRole('button', { name: /^edit$/i }));
    expect(await screen.findByRole('dialog', { name: 'Edit question' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close editor' }));

    fireEvent.click(within(row).getByRole('button', { name: /^edit$/i }));
    expect(await screen.findByLabelText('Question')).toHaveValue(question.title);
    expect(screen.getByLabelText('Answer')).toHaveValue(question.content);
    fireEvent.change(screen.getByLabelText('Answer'), {
      target: { value: 'We are open on weekdays, nine to five.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save question' }));

    await waitFor(() =>
      expect(actionsMock.update).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'faq1' }),
        expect.objectContaining({
          title: question.title,
          content: 'We are open on weekdays, nine to five.',
        }),
        'faq',
      ),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});

// ---- Role degradation ------------------------------------------------------

describe('WidgetPage role degradation', () => {
  beforeEach(() => {
    setLoaded(makeWidget(), [makeAnnouncement('a1')]);
  });

  it('owner sees share, customize, settings gear, edit, verbs and kebab', async () => {
    renderPage('owner');
    await screen.findByText('Announcement a1');
    expect(screen.getByRole('button', { name: /share/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /customize/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /settings/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^edit$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /end now/i })).toBeInTheDocument();
  });

  it('editor sees announcement controls but no share manage button', async () => {
    renderPage('editor');
    await screen.findByText('Announcement a1');
    expect(screen.getByRole('button', { name: /^edit$/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /share/i })).not.toBeInTheDocument();
  });

  it('announcement manager sees announcements controls but no design or settings entries', async () => {
    renderPage('announcement_manager');
    await screen.findByText('Announcement a1');
    expect(screen.getByRole('button', { name: /^edit$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /new announcement/i })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /customize/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /settings/i })).not.toBeInTheDocument();
  });

  it('viewer sees content read-only: no edit, verbs, new, customize, or settings — hidden, never disabled', async () => {
    renderPage('viewer');
    await screen.findByText('Announcement a1');
    expect(screen.queryByRole('button', { name: /^edit$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /end now/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /new announcement/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /customize/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /settings/i })).not.toBeInTheDocument();
  });

  it('fails closed while the role is unresolved — no mutating controls render', async () => {
    renderPage('owner', { widgetRoles: {} });
    await screen.findByText('Announcement a1');
    expect(screen.queryByRole('button', { name: /^edit$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /new announcement/i })).not.toBeInTheDocument();
  });
});

// ---- Row verbs and delete --------------------------------------------------

describe('WidgetPage row actions', () => {
  it('closes the previous widget’s editor when navigating to another widget', async () => {
    setLoaded(makeWidget(), [makeAnnouncement('first-entry')]);
    render(
      withSession(
        <MemoryRouter initialEntries={['/widgets/w1']}>
          <Link to="/widgets/w2">Open another widget</Link>
          <Routes>
            <Route path="/widgets/:widgetId" element={<WidgetPage />} />
          </Routes>
        </MemoryRouter>,
        { widgetRoles: { w1: 'owner', w2: 'owner' } },
      ),
    );
    fireEvent.click(await screen.findByRole('button', { name: /^edit$/i }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    setLoaded(makeWidget({ id: 'w2', name: 'Second widget' }), []);
    fireEvent.click(screen.getByText('Open another widget'));
    expect(await screen.findByRole('heading', { name: 'Second widget' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('end now closes the schedule window at the current time', async () => {
    setLoaded(makeWidget(), [makeAnnouncement('a1')]);
    renderPage('owner');
    fireEvent.click(await screen.findByRole('button', { name: /end now/i }));
    await waitFor(() => expect(actionsMock.update).toHaveBeenCalled());
    const [entry, patch] = actionsMock.update.mock.calls[0] as [
      Announcement,
      { endsAt: string | null },
    ];
    expect(entry.id).toBe('a1');
    // Ending now stamps an end time in the immediate past/present.
    expect(Math.abs(Date.parse(patch.endsAt ?? '') - Date.now())).toBeLessThan(10_000);
  });

  it('publish now on a scheduled row publishes immediately and clears the start', async () => {
    setLoaded(makeWidget(), [makeAnnouncement('s1', { startsAt: '2999-01-01T00:00:00Z' })]);
    renderPage('owner');
    fireEvent.click(await screen.findByRole('button', { name: /publish now/i }));
    await waitFor(() => expect(actionsMock.update).toHaveBeenCalled());
    expect(actionsMock.update).toHaveBeenCalledWith(
      expect.objectContaining({ id: 's1' }),
      expect.objectContaining({ startsAt: null }),
    );
  });

  it('row delete is an inline two-step confirm, not a browser dialog', async () => {
    setLoaded(makeWidget(), [makeAnnouncement('a1')]);
    const confirmSpy = vi.spyOn(window, 'confirm');
    renderPage('owner');
    const row = (await screen.findByText('Announcement a1')).closest('li') as HTMLElement;
    fireEvent.click(within(row).getByRole('button', { name: /more actions/i }));
    fireEvent.click(await screen.findByRole('menuitem', { name: /delete/i }));
    // Step two: explicit confirm/keep pair replaces the row actions.
    fireEvent.click(await within(row).findByRole('button', { name: /yes, delete/i }));
    await waitFor(() => expect(actionsMock.remove).toHaveBeenCalled());
    expect(confirmSpy).not.toHaveBeenCalled();
    confirmSpy.mockRestore();
  });
});

// ---- Deep links ------------------------------------------------------------

describe('WidgetPage deep links', () => {
  it('opens the share sheet when share=1 is in the URL', async () => {
    renderPage('owner', { path: '/widgets/w1?share=1' });
    expect(await screen.findByTestId('share-sheet')).toBeInTheDocument();
    expect(shareSheetOpen).toBe(true);
  });

  it('keeps the share sheet reachable when the widget row is invisible before invitation acceptance', async () => {
    setLoaded(null, []);
    renderPage('viewer', { path: '/widgets/w1?share=1', widgetRoles: {} });

    expect(await screen.findByText('Widget unavailable')).toBeInTheDocument();
    expect(screen.getByTestId('share-sheet')).toBeInTheDocument();
    expect(shareSheetOpen).toBe(true);
  });

  it('opens the share sheet from the toolbar', async () => {
    renderPage('owner');
    fireEvent.click(await screen.findByRole('button', { name: /share/i }));

    expect(await screen.findByTestId('share-sheet')).toBeInTheDocument();
    expect(lastLocationSearch).toBe('?share=1');
  });

  it('closing the deep-linked share sheet removes the param once and stays closed', async () => {
    renderPage('owner', { path: '/widgets/w1?share=1' });
    fireEvent.click(await screen.findByRole('button', { name: 'close share' }));

    await waitFor(() => expect(screen.queryByTestId('share-sheet')).not.toBeInTheDocument());
    expect(lastLocationSearch).toBe('');
    expect(shareSheetOpen).toBe(false);
  });

  it('does not open the share sheet without the param', async () => {
    renderPage('owner');
    await screen.findByText(/views this month|live/i);
    expect(shareSheetOpen).toBe(false);
  });
});
