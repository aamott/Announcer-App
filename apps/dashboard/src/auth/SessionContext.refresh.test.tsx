import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { Session, SupabaseClient, User as SupabaseAuthUser } from '@supabase/supabase-js';
import { useState } from 'react';

const mocks = vi.hoisted(() => ({
  client: null as SupabaseClient | null,
  resolveSession: vi.fn(),
  signOut: vi.fn(),
}));

vi.mock('./supabaseClient.js', () => ({
  getDashboardSupabase: () => mocks.client,
}));

vi.mock('./authApi.js', () => ({
  resolveSession: (...args: unknown[]) => mocks.resolveSession(...args),
  signOut: () => mocks.signOut(),
}));

const { SessionProvider, useSession } = await import('./SessionContext.js');

function RefreshProbe() {
  const { status, refresh, signOut, user } = useSession();
  const [refreshResult, setRefreshResult] = useState('');
  return (
    <>
      <span data-testid="status">{status}</span>
      <span data-testid="user">{user?.id}</span>
      <button type="button" onClick={() => void signOut()}>
        Sign out
      </button>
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

    const getSession = vi.fn().mockResolvedValue({ data: { session }, error: null });
    mocks.client = {
      auth: {
        getSession,
        getUser: vi.fn().mockResolvedValue({ data: { user: freshUser }, error: null }),
        onAuthStateChange: vi.fn((callback) => {
          queueMicrotask(() => callback('INITIAL_SESSION', session));
          return { data: { subscription: { unsubscribe: vi.fn() } } };
        }),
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
    expect(getSession).not.toHaveBeenCalled();
    expect(mocks.resolveSession).toHaveBeenCalledOnce();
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

describe('SessionProvider ordering', () => {
  it('clears the previous account while the replacement profile is loading', async () => {
    let listener: (event: string, session: Session | null) => void = () => {};
    mocks.client = {
      auth: {
        onAuthStateChange: vi.fn((callback) => {
          listener = callback;
          return { data: { subscription: { unsubscribe: vi.fn() } } };
        }),
      },
    } as unknown as SupabaseClient;
    const oldUser = supabaseUser(true);
    const newUser = { ...oldUser, id: 'user-2' };
    const profile = { user: oldUser, tier: 'free', emailVerified: true };
    const replacement = { ...profile, user: newUser };
    let finish!: (value: typeof replacement) => void;
    const pending = new Promise<typeof replacement>((resolve) => {
      finish = resolve;
    });
    mocks.resolveSession.mockResolvedValueOnce(profile).mockReturnValueOnce(pending);

    render(
      <SessionProvider>
        <RefreshProbe />
      </SessionProvider>,
    );
    await act(async () => listener('INITIAL_SESSION', { user: oldUser } as Session));
    expect(screen.getByTestId('user')).toHaveTextContent('user-1');
    act(() => listener('SIGNED_IN', { user: newUser } as Session));
    expect(screen.getByTestId('status')).toHaveTextContent('loading');
    expect(screen.getByTestId('user')).toBeEmptyDOMElement();
    await act(async () => finish(replacement));
    expect(screen.getByTestId('user')).toHaveTextContent('user-2');
  });

  it('does not let an older session resolution restore a signed-out user', async () => {
    let listener: (event: string, session: Session | null) => void = () => {};
    let finish!: (value: {
      user: {
        id: string;
        email: string;
        displayName: null;
        emailVerified: boolean;
        createdAt: string;
      };
      tier: string;
      emailVerified: boolean;
    }) => void;
    const pending = new Promise<Parameters<typeof finish>[0]>((resolve) => {
      finish = resolve;
    });
    const session = { user: supabaseUser(true) } as Session;
    mocks.client = {
      auth: {
        onAuthStateChange: vi.fn((callback) => {
          listener = callback;
          return { data: { subscription: { unsubscribe: vi.fn() } } };
        }),
      },
    } as unknown as SupabaseClient;
    mocks.resolveSession.mockReturnValue(pending);
    mocks.signOut.mockResolvedValue(undefined);
    render(
      <SessionProvider>
        <RefreshProbe />
      </SessionProvider>,
    );
    act(() => listener('INITIAL_SESSION', null));
    expect(screen.getByTestId('status')).toHaveTextContent('unauthenticated');
    act(() => listener('SIGNED_IN', session));
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    await act(async () => {
      finish({
        user: {
          id: 'user-1',
          email: 'a@b.com',
          displayName: null,
          emailVerified: true,
          createdAt: '',
        },
        tier: 'free',
        emailVerified: true,
      });
      await pending;
    });
    expect(screen.getByTestId('status')).toHaveTextContent('unauthenticated');
    expect(screen.getByTestId('user')).toBeEmptyDOMElement();
  });

  it('ignores an initial session that arrives after a newer auth event', () => {
    let listener: (event: string, session: Session | null) => void = () => {};
    mocks.client = {
      auth: {
        onAuthStateChange: vi.fn((callback) => {
          listener = callback;
          return { data: { subscription: { unsubscribe: vi.fn() } } };
        }),
      },
    } as unknown as SupabaseClient;
    render(
      <SessionProvider>
        <RefreshProbe />
      </SessionProvider>,
    );
    act(() => listener('SIGNED_OUT', null));
    act(() => listener('INITIAL_SESSION', { user: supabaseUser(true) } as Session));
    expect(screen.getByTestId('status')).toHaveTextContent('unauthenticated');
    expect(mocks.resolveSession).not.toHaveBeenCalled();
  });

  it('does not let a delayed refresh overwrite a newer sign-out event', async () => {
    let listener: (event: string, session: Session | null) => void = () => {};
    let finish!: (value: { data: { session: Session | null }; error: null }) => void;
    const pending = new Promise<Parameters<typeof finish>[0]>((resolve) => {
      finish = resolve;
    });
    const session = { user: supabaseUser(true) } as Session;
    mocks.client = {
      auth: {
        getSession: vi.fn().mockReturnValue(pending),
        getUser: vi.fn().mockResolvedValue({ data: { user: session.user }, error: null }),
        onAuthStateChange: vi.fn((callback) => {
          listener = callback;
          return { data: { subscription: { unsubscribe: vi.fn() } } };
        }),
      },
    } as unknown as SupabaseClient;
    mocks.resolveSession.mockResolvedValue({
      user: { id: 'user-1' },
      tier: 'free',
      emailVerified: true,
    });
    render(
      <SessionProvider>
        <RefreshProbe />
      </SessionProvider>,
    );
    act(() => listener('INITIAL_SESSION', null));
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    act(() => listener('SIGNED_OUT', null));
    await act(async () => {
      finish({ data: { session }, error: null });
      await pending;
    });
    await waitFor(() =>
      expect(screen.getByTestId('refresh-result')).toHaveTextContent('unauthenticated'),
    );
    expect(screen.getByTestId('status')).toHaveTextContent('unauthenticated');
  });

  it('ignores listener callbacks after cleanup', () => {
    let listener: (event: string, session: Session | null) => void = () => {};
    const unsubscribe = vi.fn();
    mocks.client = {
      auth: {
        onAuthStateChange: vi.fn((callback) => {
          listener = callback;
          return { data: { subscription: { unsubscribe } } };
        }),
      },
    } as unknown as SupabaseClient;
    const view = render(
      <SessionProvider>
        <RefreshProbe />
      </SessionProvider>,
    );
    view.unmount();
    act(() => listener('SIGNED_IN', { user: supabaseUser(true) } as Session));
    expect(unsubscribe).toHaveBeenCalledOnce();
    expect(mocks.resolveSession).not.toHaveBeenCalled();
  });
});
