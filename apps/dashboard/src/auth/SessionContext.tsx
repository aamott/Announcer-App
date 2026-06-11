/**
 * Session + role context for the dashboard shell.
 *
 * WP-06 replaces the original mock with a REAL Supabase-backed session while
 * preserving the context shape consumed by `PermissionGate` and the pages
 * (`user`, `tier`, `activeRole`, `isAuthenticated`, `setActiveRole`). New fields
 * (`status`, `emailVerified`, `signOut`, `refresh`) are additive.
 *
 * The client role is for UI gating ONLY — the server (RLS) is the authoritative
 * authority (see plan docs/PHASE_1_UI_PLAN.md "Permissions-Aware UI"). The
 * dev-only role switcher remains so role-gated UI stays previewable; it never
 * grants real privileges.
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
import type { Role, Tier, User } from '@announceit/types';
import { getDashboardSupabase } from './supabaseClient.js';
import { resolveSession, signOut as signOutApi } from './authApi.js';

/** Lifecycle of the authentication bootstrap. */
export type SessionStatus = 'loading' | 'authenticated' | 'unverified' | 'unauthenticated';

export interface SessionState {
  readonly user: User | null;
  readonly tier: Tier;
  /** Role on the currently active widget context (defaults when none selected). */
  readonly activeRole: Role;
  /** True only for a fully authenticated AND email-verified session. */
  readonly isAuthenticated: boolean;
  readonly status: SessionStatus;
  readonly emailVerified: boolean;
}

export interface SessionContextValue extends SessionState {
  /** Dev-only helper to preview role-gated UI. Does not affect server authz. */
  readonly setActiveRole: (role: Role) => void;
  /** Signs the user out and clears the session. */
  readonly signOut: () => Promise<void>;
  /** Re-reads the current Supabase session (e.g. after verification). */
  readonly refresh: () => Promise<void>;
}

const SessionContext = createContext<SessionContextValue | null>(null);

/** Internal bootstrap state (everything except the role + actions). */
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
  const [activeRole, setActiveRole] = useState<Role>('owner');
  const [boot, setBoot] = useState<BootstrapState>({ ...SIGNED_OUT, status: 'loading' });

  const applySession = useCallback(async (session: Session | null): Promise<void> => {
    const client = getDashboardSupabase();
    if (!session || !client) {
      setBoot(SIGNED_OUT);
      return;
    }
    const resolved = await resolveSession(client, session);
    setBoot({
      status: resolved.emailVerified ? 'authenticated' : 'unverified',
      user: resolved.user,
      tier: resolved.tier,
      emailVerified: resolved.emailVerified,
    });
  }, []);

  const refresh = useCallback(async (): Promise<void> => {
    const client = getDashboardSupabase();
    if (!client) {
      setBoot(SIGNED_OUT);
      return;
    }
    const { data } = await client.auth.getSession();
    await applySession(data.session);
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
      activeRole,
      isAuthenticated: boot.status === 'authenticated',
      status: boot.status,
      emailVerified: boot.emailVerified,
      setActiveRole,
      signOut,
      refresh,
    }),
    [boot, activeRole, signOut, refresh],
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
