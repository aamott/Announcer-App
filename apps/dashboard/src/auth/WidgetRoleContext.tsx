/**
 * Authoritative, widget-scoped role state for dashboard permission checks.
 *
 * A dashboard session has no single role: a user can own one widget and be a
 * viewer or editor on another. This provider resolves each active widget from
 * the authenticated API worker's membership endpoint and deliberately fails
 * closed while that request is pending or unavailable. The API worker and RLS
 * remain the authorization boundary; this state only keeps the UI aligned.
 */
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { MembershipView, Role } from '@announceit/types';
import { useSession } from './SessionContext.js';
import { fetchWidgetMembership } from './widgetMembershipApi.js';

/**
 * Derives an effective role from the worker response.
 *
 * Pending invitations and responses with no role intentionally resolve to
 * `null`: neither may unlock an action before the server marks membership as
 * accepted. Owners are derived from the server's explicit `isOwner` flag.
 */
export function roleFromMembership(membership: MembershipView): Role | null {
  if (membership.isOwner) return 'owner';
  return membership.accepted ? membership.role : null;
}

export type WidgetRoleStatus = 'loading' | 'ready' | 'error';

export interface WidgetRoleState {
  readonly widgetId: string;
  readonly role: Role | null;
  readonly status: WidgetRoleStatus;
  readonly error: Error | null;
}

const WidgetRoleContext = createContext<WidgetRoleState | null>(null);

export interface WidgetRoleProviderProps {
  readonly widgetId: string;
  readonly children: ReactNode;
}

/**
 * Resolves the authenticated user's actual role for one widget.
 *
 * The request is cancelled logically when the route/card changes so a late
 * response for a previous widget cannot unlock controls on the next widget.
 */
export function WidgetRoleProvider({ widgetId, children }: WidgetRoleProviderProps) {
  const inheritedRole = useContext(WidgetRoleContext);
  // StaticWidgetRoleProvider is a test seam. Let it flow through nested widget
  // components so ordinary component tests never make API-worker requests.
  if (inheritedRole?.widgetId === '__test__') return <>{children}</>;
  return <ResolvedWidgetRoleProvider widgetId={widgetId}>{children}</ResolvedWidgetRoleProvider>;
}

/** Production implementation for {@link WidgetRoleProvider}. */
function ResolvedWidgetRoleProvider({ widgetId, children }: WidgetRoleProviderProps) {
  const { isAuthenticated } = useSession();
  const [state, setState] = useState<WidgetRoleState>({
    widgetId,
    role: null,
    status: 'loading',
    error: null,
  });

  useEffect(() => {
    let current = true;

    if (!isAuthenticated || !widgetId) {
      setState({ widgetId, role: null, status: 'ready', error: null });
      return () => {
        current = false;
      };
    }

    // Reset before each request so controls never retain a prior widget's role.
    setState({ widgetId, role: null, status: 'loading', error: null });
    void fetchWidgetMembership(widgetId)
      .then((membership) => {
        if (!current) return;
        if (membership.widgetId !== widgetId) {
          throw new Error('Membership response did not match the requested widget.');
        }
        setState({ widgetId, role: roleFromMembership(membership), status: 'ready', error: null });
      })
      .catch((error: unknown) => {
        if (!current) return;
        const resolvedError =
          error instanceof Error ? error : new Error('Failed to resolve widget membership.');
        setState({ widgetId, role: null, status: 'error', error: resolvedError });
      });

    return () => {
      current = false;
    };
  }, [isAuthenticated, widgetId]);

  const value = useMemo(() => state, [state]);
  return <WidgetRoleContext.Provider value={value}>{children}</WidgetRoleContext.Provider>;
}

/**
 * Test-only static role seam. Production code must use
 * {@link WidgetRoleProvider} so roles always originate at the API worker.
 */
export function StaticWidgetRoleProvider({
  role,
  children,
}: {
  readonly role: Role | null;
  readonly children: ReactNode;
}) {
  const value = useMemo<WidgetRoleState>(
    () => ({ widgetId: '__test__', role, status: 'ready', error: null }),
    [role],
  );
  return <WidgetRoleContext.Provider value={value}>{children}</WidgetRoleContext.Provider>;
}

/**
 * Returns the current widget's authoritative role state, or `null` when a
 * widget-scoped provider was not mounted. Consumers must treat no context as
 * denied rather than falling back to a session/global role.
 */
export function useWidgetRole(): WidgetRoleState | null {
  return useContext(WidgetRoleContext);
}
