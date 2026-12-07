import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { Session, SupabaseClient, User as SupabaseAuthUser } from '@supabase/supabase-js';
import { useState } from 'react';

const mocks = vi.hoisted(() => ({
  client: null as SupabaseClient | null,
  resolveSession: vi.fn(),
}));

vi.mock('./supabaseClient.js', () => ({
  getDashboardSupabase: () => mocks.client,
}));

vi.mock('./authApi.js', () => ({
  resolveSession: (...args: unknown[]) => mocks.resolveSession(...args),
  signOut: vi.fn(),
}));

const { SessionProvider, useSession } = await import('./SessionContext.js');

function RefreshProbe() {
  const { status, refresh } = useSession();
  const [refreshResult, setRefreshResult] = useState('');
  return (
    <>
      <span data-testid="status">{status}</span>
      <span data-testid="refresh-result">{refreshResult}</span>
      <button type="button" onClick={() => void refresh().then(setRefreshResult)}>
        Refresh
      </button>
    </>
  );
}

function supabaseUser(confirmed: boolean): SupabaseAuthUser {
  return {
    id: 'user-1',
    email: 'new@user.com',
    email_confirmed_at: confirmed ? '2026-01-02T00:00:00Z' : null,
    created_at: '2026-01-01T00:00:00Z',
    user_metadata: {},
  } as SupabaseAuthUser;
}

afterEach(() => {
  mocks.client = null;
  vi.clearAllMocks();
});

describe('SessionProvider refresh', () => {
  it('uses the server-backed user so verification is not read from stale local metadata', async () => {
    const staleUser = supabaseUser(false);
    const freshUser = supabaseUser(true);
    const session = {
      access_token: 'access',
      refresh_token: 'refresh',
      token_type: 'bearer',
      expires_in: 3600,
      user: staleUser,
    } as Session;

    mocks.client = {
      auth: {
        getSession: vi.fn().mockResolvedValue({ data: { session }, error: null }),
        getUser: vi.fn().mockResolvedValue({ data: { user: freshUser }, error: null }),
        onAuthStateChange: vi.fn(() => ({
          data: { subscription: { unsubscribe: vi.fn() } },
        })),
      },
    } as unknown as SupabaseClient;

    mocks.resolveSession.mockImplementation(async (_client: unknown, current: Session) => ({
      user: {
        id: current.user.id,
        email: current.user.email ?? '',
        displayName: null,
        emailVerified: current.user.email_confirmed_at != null,
        createdAt: current.user.created_at,
      },
      tier: 'free',
      emailVerified: current.user.email_confirmed_at != null,
    }));

    render(
      <SessionProvider>
        <RefreshProbe />
      </SessionProvider>,
    );

    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('unverified'));
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));

    await waitFor(() =>
      expect(screen.getByTestId('refresh-result')).toHaveTextContent('authenticated'),
    );
    expect(screen.getByTestId('status')).toHaveTextContent('authenticated');
    expect(mocks.resolveSession).toHaveBeenLastCalledWith(
      mocks.client,
      expect.objectContaining({ user: freshUser }),
    );
  });
});
