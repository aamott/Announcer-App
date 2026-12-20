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
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { Session } from '@supabase/supabase-js';
import type { Tier, User } from '@announceit/types';
import { getDashboardSupabase } from './supabaseClient.js';
import { resolveSession, signOut as signOutApi } from './authApi.js';

/** Lifecycle of the authentication bootstrap. */
export type SessionStatus = 'loading' | 'authenticated' | 'unverified' | 'unauthenticated';

interface SessionState {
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
  const currentBoot = useRef(boot);
  const generation = useRef(0);

  const commit = useCallback((next: BootstrapState, operation: number): SessionStatus => {
    if (generation.current === operation) {
      currentBoot.current = next;
      setBoot(next);
    }
    return currentBoot.current.status;
  }, []);

  const applySession = useCallback(
    async (session: Session | null, operation: number): Promise<SessionStatus> => {
      const client = getDashboardSupabase();
      if (!session || !client) {
        return commit(SIGNED_OUT, operation);
      }
      const previousUser = currentBoot.current.user;
      if (previousUser && previousUser.id !== session.user.id) {
        commit({ ...SIGNED_OUT, status: 'loading' }, operation);
      }
      const resolved = await resolveSession(client, session);
      const status: SessionStatus = resolved.emailVerified ? 'authenticated' : 'unverified';
      return commit(
        {
          status,
          user: resolved.user,
          tier: resolved.tier,
          emailVerified: resolved.emailVerified,
        },
        operation,
      );
    },
    [commit],
  );

  const refresh = useCallback(async (): Promise<SessionStatus> => {
    const operation = ++generation.current;
    const client = getDashboardSupabase();
    if (!client) {
      return commit(SIGNED_OUT, operation);
    }

    const { data, error: sessionError } = await client.auth.getSession();
    if (sessionError) throw sessionError;
    if (!data.session) {
      return commit(SIGNED_OUT, operation);
    }

    // `getSession()` intentionally reads local storage and can retain stale
    // user metadata after another tab/device completes verification. `getUser()`
    // is the server-backed read; merge its fresh user into the current session
    // before deriving the verification state.
    const { data: userData, error: userError } = await client.auth.getUser();
    if (userError) throw userError;
    if (!userData.user) {
      return commit(SIGNED_OUT, operation);
    }

    return applySession({ ...data.session, user: userData.user }, operation);
  }, [applySession, commit]);

  const signOut = useCallback(async (): Promise<void> => {
    const operation = ++generation.current;
    await signOutApi();
    commit(SIGNED_OUT, operation);
  }, [commit]);

  useEffect(() => {
    const operationGeneration = generation;
    const client = getDashboardSupabase();
    if (!client) {
      // Unconfigured (tests / dev without env): resolve to signed-out, not loading.
      commit(SIGNED_OUT, ++operationGeneration.current);
      return () => {
        operationGeneration.current++;
      };
    }
    let active = true;
    const initialGeneration = ++operationGeneration.current;
    const { data: listener } = client.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      // Supabase also emits the stored session here. An earlier sign-in,
      // refresh, or sign-out may already have resolved it or replaced it.
      if (event === 'INITIAL_SESSION' && operationGeneration.current !== initialGeneration) return;
      void applySession(session, ++operationGeneration.current);
    });
    return () => {
      active = false;
      operationGeneration.current++;
      listener.subscription.unsubscribe();
    };
  }, [applySession, commit]);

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
