/**
 * Test helpers for rendering components inside an explicit session, bypassing
 * the real Supabase bootstrap via {@link StaticSessionProvider}.
 */
import type { ReactNode } from 'react';
import type { Role, User } from '@announceit/types';
import {
  StaticSessionProvider,
  type SessionContextValue,
  type SessionStatus,
} from '../auth/SessionContext.js';
import { StaticWidgetRolesProvider, WidgetRoleProvider } from '../auth/WidgetRoleContext.js';

const TEST_USER: User = {
  id: '00000000-0000-0000-0000-000000000001',
  email: 'owner@example.com',
  displayName: 'Test Owner',
  emailVerified: true,
  createdAt: '2026-01-01T00:00:00.000Z',
};

/** Builds a full session context value, authenticated by default. */
export function makeSession(overrides: Partial<SessionContextValue> = {}): SessionContextValue {
  const status: SessionStatus = overrides.status ?? 'authenticated';
  return {
    user: status === 'unauthenticated' ? null : TEST_USER,
    tier: 'standard',
    isAuthenticated: status === 'authenticated',
    status,
    emailVerified: status !== 'unverified' && status !== 'unauthenticated',
    signOut: async () => {},
    refresh: async () => status,
    ...overrides,
  };
}

type SessionTestOverrides = Partial<SessionContextValue> & {
  /**
   * TEST-ONLY seam: shorthand for "the user's role on widget `w1`". Production
   * sessions carry no role — permission gating is per-widget — so this input
   * is translated into the widget-role map below rather than session state.
   */
  readonly activeRole?: Role;
  /** Explicit per-widget roles for components that resolve their own widget scope. */
  readonly widgetRoles?: Readonly<Record<string, Role>>;
};

/** Wraps `ui` in static session and scoped-role providers for tests. */
export function withSession(ui: ReactNode, overrides: SessionTestOverrides = {}): ReactNode {
  const { widgetRoles, activeRole, ...sessionOverrides } = overrides;
  const session = makeSession(sessionOverrides);
  // Most leaf-component tests exercise widget `w1`. Scoping through the real
  // provider keeps the test harness aligned with production while the explicit
  // override map prevents any data fetch or cross-widget wildcard role.
  const roles = widgetRoles ?? { w1: activeRole ?? 'owner' };
  return (
    <StaticSessionProvider value={session}>
      <StaticWidgetRolesProvider roles={roles}>
        <WidgetRoleProvider widgetId="w1">{ui}</WidgetRoleProvider>
      </StaticWidgetRolesProvider>
    </StaticSessionProvider>
  );
}
