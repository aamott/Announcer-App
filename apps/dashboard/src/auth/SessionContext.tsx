/**
 * Session + role context for the dashboard shell.
 *
 * Phase 1 spine: this provides a typed surface for the current user, their tier,
 * and their role on the active widget. WP-06 (Auth) replaces the mock bootstrap
 * with real Supabase session handling; the rest of the app consumes this context
 * unchanged. The client role is for UI gating ONLY — the server (RLS) is the
 * authoritative authority (see plan docs/PHASE_1_UI_PLAN.md "Permissions-Aware UI").
 */
import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import type { Role, Tier, User } from '@announceit/types';

export interface SessionState {
  readonly user: User | null;
  readonly tier: Tier;
  /** Role on the currently active widget context (defaults when none selected). */
  readonly activeRole: Role;
  readonly isAuthenticated: boolean;
}

interface SessionContextValue extends SessionState {
  /** Dev-only helper to preview role-gated UI. Removed/replaced by WP-06. */
  readonly setActiveRole: (role: Role) => void;
}

const SessionContext = createContext<SessionContextValue | null>(null);

/** Mock user used until WP-06 wires real Supabase auth. */
const MOCK_USER: User = {
  id: '00000000-0000-0000-0000-000000000001',
  email: 'owner@example.com',
  displayName: 'Demo Owner',
  emailVerified: true,
  createdAt: new Date().toISOString(),
};

export function SessionProvider({ children }: { children: ReactNode }) {
  const [activeRole, setActiveRole] = useState<Role>('owner');

  const value = useMemo<SessionContextValue>(
    () => ({
      user: MOCK_USER,
      tier: 'standard',
      activeRole,
      isAuthenticated: true,
      setActiveRole,
    }),
    [activeRole],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

/** Access the current session. Throws if used outside the provider. */
export function useSession(): SessionContextValue {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession must be used within <SessionProvider>');
  return ctx;
}
