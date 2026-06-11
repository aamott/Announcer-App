import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { RouterProvider, createMemoryRouter } from 'react-router-dom';
import { SessionProvider } from '../auth/SessionContext.js';
import { routes } from './routes.js';

function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  return render(
    <SessionProvider>
      <RouterProvider router={router} />
    </SessionProvider>,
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
});
