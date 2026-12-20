import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation, useRoutes } from 'react-router-dom';
import { StaticSessionProvider } from '../auth/SessionContext.js';
import { RequireAuth } from '../auth/RequireAuth.js';
import { makeSession } from '../test/session.js';
import { routes } from './routes.js';

function TestRoutes() {
  return useRoutes(routes);
}

// Captures the final location after redirects so tests can assert the target
// URL precisely (MemoryRouter never touches window.location).
let lastLocation = '';
function LocationProbe() {
  const loc = useLocation();
  lastLocation = loc.pathname + loc.search;
  return null;
}

/** Renders the app at `path` with an explicit session (authenticated by default). */
function renderAt(path: string, sessionOverrides = {}) {
  return render(
    <StaticSessionProvider value={makeSession(sessionOverrides)}>
      <MemoryRouter initialEntries={[path]}>
        <TestRoutes />
        <LocationProbe />
      </MemoryRouter>
    </StaticSessionProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('dashboard routing', () => {
  it('resets protected state on account changes but keeps it for same-account refreshes', () => {
    const original = makeSession();
    const renderSession = (session: ReturnType<typeof makeSession>) => (
      <StaticSessionProvider value={session}>
        <MemoryRouter>
          <RequireAuth>
            <input aria-label="Protected input" />
          </RequireAuth>
        </MemoryRouter>
      </StaticSessionProvider>
    );
    const view = render(renderSession(original));
    const input = screen.getByLabelText('Protected input');
    fireEvent.change(input, { target: { value: 'Local account state' } });
    view.rerender(renderSession({ ...original, tier: 'premium' }));
    expect(screen.getByLabelText('Protected input')).toHaveValue('Local account state');
    if (!original.user) throw new Error('Missing account fixture.');
    view.rerender(renderSession({ ...original, user: { ...original.user, id: 'new-account' } }));
    expect(screen.getByLabelText('Protected input')).toHaveValue('');
  });
  it('renders the Overview page and primary navigation', () => {
    renderAt('/overview');
    expect(screen.getAllByText('AnnounceIt').length).toBeGreaterThan(0);
    // Primary nav destinations from the Phase 1 IA.
    for (const label of ['Overview', 'Content', 'Widgets', 'Analytics', 'Billing', 'Account']) {
      expect(screen.getAllByText(label).length).toBeGreaterThan(0);
    }
  });

  it.each([
    ['/content', 'Content'],
    ['/analytics', 'Analytics'],
    ['/billing', 'Billing'],
  ])('keeps navigation visible while loading the %s page', async (path, title) => {
    renderAt(path);
    expect(screen.getByRole('navigation', { name: 'Primary' })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: title })).toBeInTheDocument();
  });

  it('redirects index to /overview', () => {
    renderAt('/');
    // Assert the redirect target, not page content: a first-run account sees
    // the activation checklist instead of the established-account heading.
    expect(lastLocation).toBe('/overview');
  });

  it('redirects the legacy /home route to /overview', () => {
    renderAt('/home');
    expect(lastLocation).toBe('/overview');
  });

  it('serves the tab-less widget management page at the canonical route', () => {
    renderAt('/widgets/demo');
    expect(lastLocation).toBe('/widgets/demo');
    // No tab navigation exists on the widget detail surface anymore.
    expect(screen.queryByRole('tab')).not.toBeInTheDocument();
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
  });

  it.each(['overview', 'content', 'analytics'])(
    'permanently redirects the retired /widgets/:id/%s tab to the widget page',
    (tab) => {
      renderAt(`/widgets/demo/${tab}`);
      expect(lastLocation).toBe('/widgets/demo');
    },
  );

  it('redirects the retired sharing tab to the widget page with the share sheet armed', () => {
    renderAt('/widgets/demo/sharing');
    expect(lastLocation).toBe('/widgets/demo?share=1');
  });

  it.each(['design', 'settings'])(
    'keeps /widgets/:id/%s as its own canonical route (no redirect)',
    (tab) => {
      renderAt(`/widgets/demo/${tab}`);
      expect(lastLocation).toBe(`/widgets/demo/${tab}`);
    },
  );

  it('serves guided setup outside the app shell', () => {
    renderAt('/widgets/demo/setup');

    expect(lastLocation).toBe('/widgets/demo/setup');
    expect(screen.getByRole('status', { name: 'Loading widget setup' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /exit setup/i })).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Primary' })).not.toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Mobile primary' })).not.toBeInTheDocument();
  });

  it('serves invitation review outside the app shell', () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise<Response>(() => {})),
    );
    renderAt('/invite/invitation-token');

    expect(screen.getByRole('status', { name: 'Loading invitation' })).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Primary' })).not.toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Mobile primary' })).not.toBeInTheDocument();
  });

  it('shows a not-found page for unknown routes', () => {
    renderAt('/totally-unknown');
    expect(screen.getByText('Page not found')).toBeInTheDocument();
  });

  it('redirects unauthenticated users from a protected route to sign in', () => {
    renderAt('/overview', { status: 'unauthenticated' });
    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
  });

  it('sends an unverified session to the verify-email screen', () => {
    renderAt('/overview', { status: 'unverified', emailVerified: false });
    expect(screen.getByRole('heading', { name: 'Check your email' })).toBeInTheDocument();
  });
});
