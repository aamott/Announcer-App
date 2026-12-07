/**
 * Session + role context for the dashboard shell.
 *
 * WP-06 replaces the original mock with a REAL Supabase-backed session while
 * preserving the session shape consumed by the shell and pages. Widget roles
 * are resolved separately by `WidgetRoleProvider`, because a user has a
 * different role on each widget. There is no session-level role: permission
 * gating is always per-widget, so the former dev role-preview affordance was
 * removed rather than kept as a misleading shell control.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { Session } from '@supabase/supabase-js';
import type { Tier, User } from '@announceit/types';
import { getDashboardSupabase } from './supabaseClient.js';
import { resolveSession, signOut as signOutApi } from './authApi.js';

/** Lifecycle of the authentication bootstrap. */
export type SessionStatus = 'loading' | 'authenticated' | 'unverified' | 'unauthenticated';

export interface SessionState {
  readonly user: User | null;
  readonly tier: Tier;
  /** True only for a fully authenticated AND email-verified session. */
  readonly isAuthenticated: boolean;
  readonly status: SessionStatus;
  readonly emailVerified: boolean;
}

export interface SessionContextValue extends SessionState {
  /** Signs the user out and clears the session. */
  readonly signOut: () => Promise<void>;
  /** Re-reads the current Supabase session/user (e.g. after verification). */
  readonly refresh: () => Promise<SessionStatus>;
}

const SessionContext = createContext<SessionContextValue | null>(null);

/** Internal bootstrap state (everything except the actions). */
interface BootstrapState {
  readonly status: SessionStatus;
  readonly user: User | null;
  readonly tier: Tier;
  readonly emailVerified: boolean;
}

const SIGNED_OUT: BootstrapState = {
  status: 'unauthenticated',
  user: null,
  tier: 'free',
  emailVerified: false,
};

/**
 * Real session provider. Bootstraps from the persisted Supabase session and
 * subscribes to auth state changes (sign-in/out, token refresh, verification).
 */
export function SessionProvider({ children }: { children: ReactNode }) {
  const [boot, setBoot] = useState<BootstrapState>({ ...SIGNED_OUT, status: 'loading' });

  const applySession = useCallback(async (session: Session | null): Promise<SessionStatus> => {
    const client = getDashboardSupabase();
    if (!session || !client) {
      setBoot(SIGNED_OUT);
      return 'unauthenticated';
    }
    const resolved = await resolveSession(client, session);
    const status: SessionStatus = resolved.emailVerified ? 'authenticated' : 'unverified';
    setBoot({
      status,
      user: resolved.user,
      tier: resolved.tier,
      emailVerified: resolved.emailVerified,
    });
    return status;
  }, []);

  const refresh = useCallback(async (): Promise<SessionStatus> => {
    const client = getDashboardSupabase();
    if (!client) {
      setBoot(SIGNED_OUT);
      return 'unauthenticated';
    }

    const { data, error: sessionError } = await client.auth.getSession();
    if (sessionError) throw sessionError;
    if (!data.session) {
      setBoot(SIGNED_OUT);
      return 'unauthenticated';
    }

    // `getSession()` intentionally reads local storage and can retain stale
    // user metadata after another tab/device completes verification. `getUser()`
    // is the server-backed read; merge its fresh user into the current session
    // before deriving the verification state.
    const { data: userData, error: userError } = await client.auth.getUser();
    if (userError) throw userError;
    if (!userData.user) {
      setBoot(SIGNED_OUT);
      return 'unauthenticated';
    }

    return applySession({ ...data.session, user: userData.user });
  }, [applySession]);

  const signOut = useCallback(async (): Promise<void> => {
    await signOutApi();
    setBoot(SIGNED_OUT);
  }, []);

  useEffect(() => {
    const client = getDashboardSupabase();
    if (!client) {
      // Unconfigured (tests / dev without env): resolve to signed-out, not loading.
      setBoot(SIGNED_OUT);
      return;
    }
    let active = true;
    void client.auth.getSession().then(({ data }) => {
      if (active) void applySession(data.session);
    });
    const { data: listener } = client.auth.onAuthStateChange((_event, session) => {
      void applySession(session);
    });
    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [applySession]);

  const value = useMemo<SessionContextValue>(
    () => ({
      user: boot.user,
      tier: boot.tier,
      isAuthenticated: boot.status === 'authenticated',
      status: boot.status,
      emailVerified: boot.emailVerified,
      signOut,
      refresh,
    }),
    [boot, signOut, refresh],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

/**
 * Static provider seam for tests/storybook: supplies an explicit session value
 * without touching Supabase. Production code uses {@link SessionProvider}.
 */
export function StaticSessionProvider({
  value,
  children,
}: {
  value: SessionContextValue;
  children: ReactNode;
}) {
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

/** Access the current session. Throws if used outside the provider. */
export function useSession(): SessionContextValue {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession must be used within <SessionProvider>');
  return ctx;
}
