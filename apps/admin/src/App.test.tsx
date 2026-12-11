/**
 * Unit tests for the admin App shell (WP-13).
 *
 * The real provider is covered in `AdminSessionContext.test.tsx`; here a static
 * session boundary isolates the shell's three routing states.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import type { AdminSessionValue } from './auth/AdminSessionContext.js';
import { App } from './App.js';

const mocks = vi.hoisted(() => ({
  session: {
    status: 'unauthenticated',
    accessToken: null,
    userEmail: null,
    signOut: vi.fn(),
  } as AdminSessionValue,
}));

vi.mock('./auth/AdminSessionContext.js', () => ({
  AdminSessionProvider: ({ children }: { readonly children: React.ReactNode }) => children,
  useAdminSession: () => mocks.session,
}));

function setSession(overrides: Partial<AdminSessionValue>) {
  mocks.session = {
    status: 'unauthenticated',
    accessToken: null,
    userEmail: null,
    signOut: vi.fn(),
    ...overrides,
  };
}

describe('Admin App', () => {
  beforeEach(() => {
    setSession({});
  });

  it('shows a loading state while the session bootstraps', () => {
    setSession({ status: 'loading' });
    render(<App />);
    expect(screen.getByRole('status', { name: 'Loading admin session' })).toBeInTheDocument();
  });

  it('shows the sign-in form when unauthenticated', () => {
    render(<App />);
    expect(screen.getByRole('heading', { name: 'AnnounceIt Admin' })).toBeInTheDocument();
    expect(screen.getByLabelText('Admin sign in')).toBeInTheDocument();
  });

  it('shows the operator lookup shell when authenticated and wires sign-out', () => {
    const signOut = vi.fn().mockResolvedValue(undefined);
    setSession({
      status: 'authenticated',
      accessToken: 'token',
      userEmail: 'op@example.com',
      signOut,
    });
    render(<App />);

    expect(screen.getByText('op@example.com')).toBeInTheDocument();
    expect(screen.getByLabelText('Search query')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Sign Out' }));
    expect(signOut).toHaveBeenCalledTimes(1);
  });
});
