/**
 * Guided setup page tests: picker selection/resumption, exact embed placement,
 * honest developer handoff, stale escalation, direct-verified routing, and the
 * in-session success transition. The data hook is mocked; verification phase
 * derivation and passive-check wiring remain real.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { Role, Widget } from '@announceit/types';
import { makeSession, withSession } from '../../test/session.js';
import { StaticSessionProvider } from '../../auth/SessionContext.js';
import type { WidgetState } from '../../widgets/useWidgets.js';
import { selectGuidedSetupPlatform } from '../../widgets/guidedSetupProgress.js';

let widgetState: WidgetState;
vi.mock('../../widgets/useWidgets.js', () => ({
  useWidget: () => widgetState,
}));

// Controlled seams for the account-level role loader: most tests bypass it via
// StaticWidgetRolesProvider, but the role-error test exercises the real
// failure path through these mocks.
const fetchRolesMock = vi.fn<(userId: string) => Promise<ReadonlyMap<string, Role>>>(
  async () => new Map(),
);
const invalidateRolesMock = vi.fn();
vi.mock('../../auth/widgetMembershipApi.js', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../auth/widgetMembershipApi.js')>();
  return {
    ...original,
    fetchAccountWidgetRoles: (userId: string) => fetchRolesMock(userId),
    subscribeToWidgetRoleInvalidations: () => () => {},
    invalidateWidgetRoles: () => invalidateRolesMock(),
  };
});

const { WidgetSetupPage } = await import('./WidgetSetupPage.js');

function makeWidget(overrides: Partial<Widget> = {}): Widget {
  return {
    id: 'w1',
    ownerId: 'u1',
    type: 'announcement',
    name: 'Holiday Sale Banner',
    config: { themeId: 'default', tokens: {}, customCss: null, maxItems: null },
    status: 'active',
    deletedAt: null,
    firstServedAt: null,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

function setWidget(widget: Widget | null): void {
  widgetState = {
    widget,
    loading: false,
    error: null,
    reload: vi.fn(),
    refresh: vi.fn(),
    setWidget: vi.fn(),
  };
}

function setupRoutes() {
  return (
    <MemoryRouter initialEntries={['/widgets/w1/setup']}>
      <Routes>
        <Route path="/widgets/:widgetId/setup" element={<WidgetSetupPage />} />
        <Route path="/widgets/:widgetId" element={<div data-testid="management-route" />} />
        <Route path="/widgets" element={<div data-testid="widgets-list" />} />
      </Routes>
    </MemoryRouter>
  );
}

function renderSetup(path = '/widgets/w1/setup', role: Role = 'owner') {
  return render(
    withSession(
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/widgets/:widgetId/setup" element={<WidgetSetupPage />} />
          <Route path="/widgets/:widgetId" element={<div data-testid="management-route" />} />
          <Route path="/widgets" element={<div data-testid="widgets-list" />} />
        </Routes>
      </MemoryRouter>,
      { widgetRoles: { w1: role } },
    ),
  );
}

beforeEach(() => {
  window.localStorage.clear();
  fetchRolesMock.mockReset().mockResolvedValue(new Map());
  invalidateRolesMock.mockReset();
  setWidget(makeWidget());
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText: vi.fn(async () => undefined) },
  });
});

describe('WidgetSetupPage platform flow', () => {
  it('starts at the platform picker without install steps or verification copy', () => {
    renderSetup();

    expect(
      screen.getByRole('heading', { name: 'Where is your website built?' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Step 1 of 3')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /exit setup/i })).toHaveAttribute('href', '/widgets');
    expect(screen.getByRole('link', { name: 'Skip for now' })).toHaveAttribute(
      'href',
      '/widgets/w1',
    );
    expect(screen.queryByText('Put it on the page')).not.toBeInTheDocument();
    expect(screen.queryByText(/Waiting for your widget/)).not.toBeInTheDocument();
  });

  it('selecting a platform advances to tailored steps with the embed at the paste step', async () => {
    renderSetup();
    fireEvent.click(screen.getByRole('button', { name: /Squarespace/ }));

    expect(await screen.findByText('Step 2 of 3')).toBeInTheDocument();
    expect(screen.getByText('Squarespace steps')).toBeInTheDocument();
    expect(screen.getByText('Paste this into the Code block')).toBeInTheDocument();

    const pasteStep = screen.getByText('Paste this into the Code block').closest('li');
    expect(pasteStep).not.toBeNull();
    expect(pasteStep?.textContent).toContain('data-announceit="w1"');
    expect(pasteStep?.textContent).toContain('/embed/w1.js');
    expect(screen.getByText(/Waiting for your widget to appear/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open local embed test page' })).toHaveAttribute(
      'href',
      '/dev/embed-test/w1',
    );
  });

  it('changing the platform replaces the selected instruction set', async () => {
    renderSetup();
    fireEvent.click(screen.getByRole('button', { name: /Squarespace/ }));
    expect(await screen.findByText('Squarespace steps')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /WordPress/ }));
    expect(await screen.findByText('WordPress steps')).toBeInTheDocument();
    expect(screen.queryByText('Squarespace steps')).not.toBeInTheDocument();
    expect(screen.getByText('Paste this into the Custom HTML block')).toBeInTheDocument();
  });

  it('resumes at the stored platform after exiting and re-entering', () => {
    selectGuidedSetupPlatform('w1', 'webflow', new Date());
    renderSetup();

    expect(screen.getByText('Step 2 of 3')).toBeInTheDocument();
    expect(screen.getByText('Webflow steps')).toBeInTheDocument();
    expect(screen.getByText('Paste this into the HTML Embed Code Editor')).toBeInTheDocument();
  });

  it('copies the exact embed snippet with the shared copy primitive', async () => {
    renderSetup();
    fireEvent.click(screen.getByRole('button', { name: /Plain HTML/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Copy embed code' }));

    expect(navigator.clipboard.writeText).toHaveBeenCalledWith(
      expect.stringContaining('<div data-announceit="w1"></div>'),
    );
    expect(await screen.findByRole('button', { name: 'Copied!' })).toBeInTheDocument();
  });
});

describe('WidgetSetupPage verification states', () => {
  it('manual Check now triggers a silent refresh', async () => {
    renderSetup();
    fireEvent.click(screen.getByRole('button', { name: /Squarespace/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Check now' }));

    expect(widgetState.refresh).toHaveBeenCalledTimes(1);
  });

  it('escalates without blame after five minutes and shows ordered causes', () => {
    const staleStart = new Date(Date.now() - 6 * 60 * 1000);
    selectGuidedSetupPlatform('w1', 'squarespace', staleStart);
    renderSetup();

    expect(screen.getByText('Step 3 of 3')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'We haven’t seen the widget yet.' }),
    ).toBeInTheDocument();
    expect(screen.getByText('The four most likely causes')).toBeInTheDocument();
    expect(screen.getByText(/That’s common/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Skip for now' })).toHaveAttribute(
      'href',
      '/widgets/w1',
    );
    expect(screen.queryByText(/failed/i)).not.toBeInTheDocument();
  });

  it('shows the one-time success moment when verification arrives during setup', () => {
    const view = renderSetup();
    fireEvent.click(screen.getByRole('button', { name: /Squarespace/ }));

    setWidget(makeWidget({ firstServedAt: '2026-03-01T14:47:00Z' }));
    view.rerender(withSession(setupRoutes(), { widgetRoles: { w1: 'owner' } }));

    expect(screen.getByRole('heading', { name: 'It’s live!' })).toBeInTheDocument();
    expect(screen.getByText(/browser-originated embed request/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Post your first announcement' })).toHaveAttribute(
      'href',
      '/content?create=1&widget=w1',
    );
    expect(screen.queryByRole('link', { name: 'Go to your widget' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Skip for now' })).not.toBeInTheDocument();
  });

  it('redirects a direct setup deep link for an already verified widget to management', () => {
    setWidget(makeWidget({ firstServedAt: '2026-03-01T14:47:00Z' }));
    renderSetup();

    expect(screen.getByTestId('management-route')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'It’s live!' })).not.toBeInTheDocument();
  });

  it('reopens the install flow for a verified widget via ?restart=1', () => {
    setWidget(makeWidget({ firstServedAt: '2026-03-01T14:47:00Z' }));
    renderSetup('/widgets/w1/setup?restart=1');

    expect(
      screen.getByRole('heading', { name: 'Where is your website built?' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to widget' })).toHaveAttribute(
      'href',
      '/widgets/w1',
    );
    expect(screen.queryByRole('link', { name: 'Skip for now' })).not.toBeInTheDocument();
    expect(screen.queryByTestId('management-route')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'It’s live!' })).not.toBeInTheDocument();
    // Restart has no step metaphor — the "Step n of 3" indicator stays hidden.
    expect(screen.queryByText(/Step \d of 3/)).not.toBeInTheDocument();
  });
});

describe('WidgetSetupPage role resolution failure', () => {
  it('shows the shared error state with retry instead of redirecting', async () => {
    fetchRolesMock.mockRejectedValue(new Error('Roles unavailable'));
    render(
      <StaticSessionProvider value={makeSession()}>
        <MemoryRouter initialEntries={['/widgets/w1/setup']}>
          <Routes>
            <Route path="/widgets/:widgetId/setup" element={<WidgetSetupPage />} />
            <Route path="/widgets/:widgetId" element={<div data-testid="management-route" />} />
          </Routes>
        </MemoryRouter>
      </StaticSessionProvider>,
    );

    expect(await screen.findByText('Roles unavailable')).toBeInTheDocument();
    expect(screen.queryByTestId('management-route')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(invalidateRolesMock).toHaveBeenCalledTimes(1);
  });
});

describe('WidgetSetupPage role gating', () => {
  it('redirects a collaborator without widget config access to the widget page', () => {
    renderSetup('/widgets/w1/setup', 'viewer');

    expect(screen.getByTestId('management-route')).toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: 'Where is your website built?' }),
    ).not.toBeInTheDocument();
  });

  it('lets an editor use guided setup', () => {
    renderSetup('/widgets/w1/setup', 'editor');

    expect(
      screen.getByRole('heading', { name: 'Where is your website built?' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Skip for now' })).toHaveAttribute(
      'href',
      '/widgets/w1',
    );
  });
});

describe('WidgetSetupPage developer handoff', () => {
  it('builds a prefilled mailto draft with instructions, embed code, setup link, and note', async () => {
    renderSetup();
    fireEvent.click(screen.getByRole('button', { name: /Squarespace/ }));

    fireEvent.change(await screen.findByLabelText('Developer email'), {
      target: { value: 'dev@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Optional note'), {
      target: { value: 'Please add it near the top.' },
    });

    const link = screen.getByRole('link', { name: 'Open email draft' });
    const href = link.getAttribute('href') ?? '';
    expect(href).toMatch(/^mailto:dev%40example\.com\?/);
    expect(decodeURIComponent(href)).toContain('Install the "Holiday Sale Banner" widget');
    expect(decodeURIComponent(href)).toContain('Add a Code block');
    expect(decodeURIComponent(href)).toContain('<div data-announceit="w1"></div>');
    expect(decodeURIComponent(href)).toContain('/widgets/w1/setup');
    expect(decodeURIComponent(href)).toContain('Please add it near the top.');
    expect(screen.getByText(/does not send this email on a server/)).toBeInTheDocument();
  });
});
