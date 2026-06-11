import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { RouterProvider, createMemoryRouter } from 'react-router-dom';
import { StaticSessionProvider } from '../auth/SessionContext.js';
import { makeSession } from '../test/session.js';
import { routes } from './routes.js';

/** Renders the app at `path` with an explicit session (authenticated by default). */
function renderAt(path: string, sessionOverrides = {}) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  return render(
    <StaticSessionProvider value={makeSession(sessionOverrides)}>
      <RouterProvider router={router} />
    </StaticSessionProvider>,
  );
}

describe('dashboard routing', () => {
  it('renders the Home page and primary navigation', () => {
    renderAt('/home');
    expect(screen.getAllByText('AnnounceIt').length).toBeGreaterThan(0);
    // Primary nav destinations from the Phase 1 IA.
    for (const label of ['Home', 'Content', 'Widgets', 'Analytics', 'Billing', 'Account']) {
      expect(screen.getAllByText(label).length).toBeGreaterThan(0);
    }
  });

  it('redirects index to /home', () => {
    renderAt('/');
    expect(screen.getByRole('heading', { name: 'Home' })).toBeInTheDocument();
  });

  it('renders the generic widget-detail tabs', () => {
    renderAt('/widgets/demo/content');
    for (const tab of ['Content', 'Design', 'Analytics', 'Sharing', 'Settings']) {
      expect(screen.getAllByText(tab).length).toBeGreaterThan(0);
    }
  });

  it('shows a not-found page for unknown routes', () => {
    renderAt('/totally-unknown');
    expect(screen.getByText('Page not found')).toBeInTheDocument();
  });

  it('redirects unauthenticated users from a protected route to sign in', () => {
    renderAt('/home', { status: 'unauthenticated' });
    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
  });

  it('sends an unverified session to the verify-email screen', () => {
    renderAt('/home', { status: 'unverified', emailVerified: false });
    expect(screen.getByRole('heading', { name: 'Verify your email' })).toBeInTheDocument();
  });
});
