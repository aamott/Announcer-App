/**
 * Test helpers for rendering components inside an explicit session, bypassing
 * the real Supabase bootstrap via {@link StaticSessionProvider}.
 */
import type { ReactNode } from 'react';
import type { User } from '@announceit/types';
import {
  StaticSessionProvider,
  type SessionContextValue,
  type SessionStatus,
} from '../auth/SessionContext.js';
import { StaticWidgetRoleProvider } from '../auth/WidgetRoleContext.js';

const TEST_USER: User = {
  id: '00000000-0000-0000-0000-000000000001',
  email: 'owner@example.com',
  displayName: 'Test Owner',
  emailVerified: true,
  createdAt: '2026-01-01T00:00:00.000Z',
};

/** Builds a full session context value, authenticated + owner by default. */
export function makeSession(overrides: Partial<SessionContextValue> = {}): SessionContextValue {
  const status: SessionStatus = overrides.status ?? 'authenticated';
  return {
    user: status === 'unauthenticated' ? null : TEST_USER,
    tier: 'standard',
    activeRole: 'owner',
    isAuthenticated: status === 'authenticated',
    status,
    emailVerified: status !== 'unverified' && status !== 'unauthenticated',
    setActiveRole: () => {},
    signOut: async () => {},
    refresh: async () => {},
    ...overrides,
  };
}

/** Wraps `ui` in a static session provider for tests. */
export function withSession(
  ui: ReactNode,
  overrides: Partial<SessionContextValue> = {},
): ReactNode {
  const session = makeSession(overrides);
  return (
    <StaticSessionProvider value={session}>
      <StaticWidgetRoleProvider role={session.activeRole}>{ui}</StaticWidgetRoleProvider>
    </StaticSessionProvider>
  );
}
