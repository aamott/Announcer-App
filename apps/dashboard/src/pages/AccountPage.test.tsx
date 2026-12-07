import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { StaticSessionProvider } from '../auth/SessionContext.js';
import { makeSession } from '../test/session.js';
import { AccountPage } from './AccountPage.js';

vi.mock('../auth/authApi.js', () => ({
  resendVerification: vi.fn(async () => {}),
}));

function renderPage(overrides: Parameters<typeof makeSession>[0] = {}) {
  return render(
    <MemoryRouter>
      <StaticSessionProvider value={makeSession(overrides)}>
        <AccountPage />
      </StaticSessionProvider>
    </MemoryRouter>,
  );
}

afterEach(() => vi.clearAllMocks());

describe('AccountPage', () => {
  it('renders profile, email, security, and workspace sections', () => {
    renderPage();
    expect(screen.getByRole('heading', { name: 'Profile' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Email' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Sign-in & security' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Workspace' })).toBeInTheDocument();
    expect(screen.getByText('Test Owner')).toBeInTheDocument();
    expect(screen.getAllByText('owner@example.com').length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Standard/).length).toBeGreaterThan(0);
  });

  it('shows the verified email state without a resend control', () => {
    renderPage();
    expect(screen.getByText('✓ Verified')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Resend verification' })).not.toBeInTheDocument();
  });

  it('offers resend verification in the unverified state', () => {
    renderPage({ emailVerified: false });
    expect(screen.getByText('Not verified')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Resend verification' })).toBeInTheDocument();
  });

  it('renders sign out as a normal-emphasis action, never danger', () => {
    renderPage();
    const signOut = screen.getByRole('button', { name: 'Sign out' });
    expect(signOut.className).not.toContain('bg-danger');
  });

  it('links password reset to the real auth flow', () => {
    renderPage();
    expect(screen.getByRole('link', { name: 'Reset password' })).toHaveAttribute(
      'href',
      '/reset-password',
    );
  });

  it('links workspace shortcuts to billing and analytics', () => {
    renderPage();
    expect(screen.getByRole('link', { name: 'Open billing' })).toHaveAttribute('href', '/billing');
    expect(screen.getByRole('link', { name: 'Open analytics' })).toHaveAttribute(
      'href',
      '/analytics',
    );
  });

  it('invents no danger zone, profile editing, or sharing content', () => {
    renderPage();
    expect(screen.queryByText(/[Dd]elete account/)).not.toBeInTheDocument();
    expect(screen.queryByText(/[Dd]anger zone/)).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Display name')).not.toBeInTheDocument();
    // The sharing integration slot stays empty until plan:collaboration-inbox.
    expect(screen.queryByRole('heading', { name: 'Sharing' })).not.toBeInTheDocument();
    expect(screen.queryByText(/invitation/i)).not.toBeInTheDocument();
  });
});
