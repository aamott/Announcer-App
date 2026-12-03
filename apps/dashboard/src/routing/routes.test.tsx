import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, useRoutes } from 'react-router-dom';
import { StaticSessionProvider } from '../auth/SessionContext.js';
import { makeSession } from '../test/session.js';
import { routes } from './routes.js';

function TestRoutes() {
  return useRoutes(routes);
}

/** Renders the app at `path` with an explicit session (authenticated by default). */
function renderAt(path: string, sessionOverrides = {}) {
  return render(
    <StaticSessionProvider value={makeSession(sessionOverrides)}>
      <MemoryRouter initialEntries={[path]}>
        <TestRoutes />
      </MemoryRouter>
    </StaticSessionProvider>,
  );
}

describe('dashboard routing', () => {
  it('renders the Overview page and primary navigation', () => {
    renderAt('/overview');
    expect(screen.getAllByText('AnnounceIt').length).toBeGreaterThan(0);
    // Primary nav destinations from the Phase 1 IA.
    for (const label of ['Overview', 'Content', 'Widgets', 'Analytics', 'Billing', 'Account']) {
      expect(screen.getAllByText(label).length).toBeGreaterThan(0);
    }
  });

  it('redirects index to /overview', () => {
    renderAt('/');
    expect(screen.getByRole('heading', { name: 'Overview' })).toBeInTheDocument();
  });

  it('redirects the legacy /home route to /overview', () => {
    renderAt('/home');
    expect(screen.getByRole('heading', { name: 'Overview' })).toBeInTheDocument();
  });

  it('renders the generic widget-detail tabs', () => {
    renderAt('/widgets/demo/content');
    for (const tab of ['Overview', 'Content', 'Design', 'Analytics', 'Sharing', 'Settings']) {
      expect(screen.getAllByText(tab).length).toBeGreaterThan(0);
    }
  });

  it('redirects the widget-detail index to the Overview tab', () => {
    renderAt('/widgets/demo');
    // The Overview tab renders its embed-status card regardless of data load.
    expect(screen.getByText('Embed status')).toBeInTheDocument();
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
    expect(screen.getByRole('heading', { name: 'Verify your email' })).toBeInTheDocument();
  });
});
