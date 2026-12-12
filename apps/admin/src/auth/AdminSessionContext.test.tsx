import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminSessionProvider, useAdminSession } from './AdminSessionContext.js';

const mocks = vi.hoisted(() => ({ getAdminSupabase: vi.fn() }));

vi.mock('./supabaseClient.js', () => ({ getAdminSupabase: mocks.getAdminSupabase }));

interface MockAuth {
  getSession: ReturnType<typeof vi.fn>;
  onAuthStateChange: ReturnType<typeof vi.fn>;
  signOut: ReturnType<typeof vi.fn>;
}

function clientWithSession(session: unknown): {
  client: { auth: MockAuth };
  authListener: (event: string, nextSession: unknown) => void;
} {
  let authListener: (event: string, nextSession: unknown) => void = (_event, _nextSession) =>
    undefined;
  const auth: MockAuth = {
    getSession: vi.fn().mockResolvedValue({ data: { session } }),
    onAuthStateChange: vi.fn((callback: (event: string, nextSession: unknown) => void) => {
      authListener = callback;
      return { data: { subscription: { unsubscribe: vi.fn() } } };
    }),
    signOut: vi.fn().mockResolvedValue({ error: null }),
  };
  return {
    client: { auth },
    authListener: (event, nextSession) => authListener(event, nextSession),
  };
}

const session = {
  access_token: 'admin-access-token',
  user: { email: 'operator@example.com' },
};

function SessionProbe() {
  const { status, accessToken, userEmail, signOut } = useAdminSession();
  return (
    <div>
      <output aria-label="session status">{status}</output>
      <output aria-label="access token">{accessToken ?? ''}</output>
      <output aria-label="user email">{userEmail ?? ''}</output>
      <button type="button" onClick={() => void signOut()}>
        Probe sign out
      </button>
    </div>
  );
}

function renderProvider() {
  return render(
    <AdminSessionProvider>
      <SessionProbe />
    </AdminSessionProvider>,
  );
}

describe('AdminSessionProvider', () => {
  beforeEach(() => {
    mocks.getAdminSupabase.mockReset();
  });

  it('bootstraps an authenticated session and follows auth-state changes', async () => {
    const { client, authListener } = clientWithSession(session);
    mocks.getAdminSupabase.mockReturnValue(client);
    renderProvider();

    await waitFor(() => {
      expect(screen.getByLabelText('session status')).toHaveTextContent('authenticated');
    });
    expect(screen.getByLabelText('access token')).toHaveTextContent('admin-access-token');
    expect(screen.getByLabelText('user email')).toHaveTextContent('operator@example.com');

    act(() => authListener('SIGNED_OUT', null));
    expect(screen.getByLabelText('session status')).toHaveTextContent('unauthenticated');
    expect(screen.getByLabelText('access token')).toHaveTextContent('');
  });

  it('signs out through Supabase and clears local session state', async () => {
    const { client } = clientWithSession(session);
    mocks.getAdminSupabase.mockReturnValue(client);
    renderProvider();
    await waitFor(() => {
      expect(screen.getByLabelText('session status')).toHaveTextContent('authenticated');
    });

    fireEvent.click(screen.getByRole('button', { name: 'Probe sign out' }));

    await waitFor(() => expect(client.auth.signOut).toHaveBeenCalledTimes(1));
    expect(screen.getByLabelText('session status')).toHaveTextContent('unauthenticated');
    expect(screen.getByLabelText('access token')).toHaveTextContent('');
  });

  it('falls back to the sign-in state when session bootstrap fails', async () => {
    const { client } = clientWithSession(null);
    client.auth.getSession.mockRejectedValue(new Error('offline'));
    mocks.getAdminSupabase.mockReturnValue(client);
    renderProvider();

    await waitFor(() => {
      expect(screen.getByLabelText('session status')).toHaveTextContent('unauthenticated');
    });
  });
});
