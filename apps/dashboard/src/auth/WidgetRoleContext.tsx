/**
 * Widget-scoped role state for dashboard permission checks.
 *
 * A dashboard session has no single role: a user can own one widget and be a
 * viewer or editor on another. Each scope reads from the shared account-level
 * role loader in `widgetMembershipApi`, so a grid of cards costs a bounded
 * account query rather than one request per card. Roles deliberately fail
 * closed while loading, missing, or unavailable. RLS and the API worker remain
 * the authorization boundary; this state only keeps the UI aligned.
 */
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Role } from '@announceit/types';
import { useSession } from './SessionContext.js';
import {
  fetchAccountWidgetRoles,
  fetchWidgetRole,
  subscribeToWidgetRoleInvalidations,
} from './widgetMembershipApi.js';

export type WidgetRoleStatus = 'loading' | 'ready' | 'error';

export interface WidgetRoleState {
  readonly widgetId: string;
  readonly role: Role | null;
  readonly status: WidgetRoleStatus;
  readonly error: Error | null;
}

const WidgetRoleContext = createContext<WidgetRoleState | null>(null);
const WidgetRoleOverridesContext = createContext<ReadonlyMap<string, Role> | null>(null);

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
  const overrides = useContext(WidgetRoleOverridesContext);
  const overrideValue = useMemo<WidgetRoleState | null>(
    () =>
      overrides
        ? { widgetId, role: overrides.get(widgetId) ?? null, status: 'ready', error: null }
        : null,
    [overrides, widgetId],
  );
  if (overrideValue) {
    return (
      <WidgetRoleContext.Provider value={overrideValue}>{children}</WidgetRoleContext.Provider>
    );
  }
  return <ResolvedWidgetRoleProvider widgetId={widgetId}>{children}</ResolvedWidgetRoleProvider>;
}

interface InternalWidgetRoleState extends WidgetRoleState {
  readonly userId: string | null;
  readonly version: number;
}

function loadingState(
  widgetId: string,
  userId: string | null,
  version: number,
): InternalWidgetRoleState {
  return { widgetId, userId, version, role: null, status: 'loading', error: null };
}

/** Production implementation for {@link WidgetRoleProvider}. */
function ResolvedWidgetRoleProvider({ widgetId, children }: WidgetRoleProviderProps) {
  const { isAuthenticated, user } = useSession();
  const userId = user?.id ?? null;
  const [invalidationVersion, setInvalidationVersion] = useState(0);
  const [state, setState] = useState<InternalWidgetRoleState>(() =>
    loadingState(widgetId, userId, 0),
  );

  useEffect(
    () => subscribeToWidgetRoleInvalidations(() => setInvalidationVersion((v) => v + 1)),
    [],
  );

  useEffect(() => {
    let current = true;

    if (!isAuthenticated || !userId || !widgetId) {
      setState({
        widgetId,
        userId,
        version: invalidationVersion,
        role: null,
        status: 'ready',
        error: null,
      });
      return () => {
        current = false;
      };
    }

    // Reset before each resolution so controls never retain a prior widget's role.
    setState(loadingState(widgetId, userId, invalidationVersion));
    void fetchWidgetRole(widgetId, userId)
      .then((role) => {
        if (!current) return;
        setState({
          widgetId,
          userId,
          version: invalidationVersion,
          role,
          status: 'ready',
          error: null,
        });
      })
      .catch((error: unknown) => {
        if (!current) return;
        const resolvedError =
          error instanceof Error ? error : new Error('Failed to resolve widget membership.');
        setState({
          widgetId,
          userId,
          version: invalidationVersion,
          role: null,
          status: 'error',
          error: resolvedError,
        });
      });

    return () => {
      current = false;
    };
  }, [isAuthenticated, userId, widgetId, invalidationVersion]);

  // Even before the effect cleanup/reset runs, never expose a role captured for
  // another widget, user, or invalidation generation. This closes the transient
  // render window that would otherwise flash owner controls after navigation.
  const value = useMemo<WidgetRoleState>(() => {
    const current =
      state.widgetId === widgetId &&
      state.userId === userId &&
      state.version === invalidationVersion;
    return current ? state : loadingState(widgetId, userId, invalidationVersion);
  }, [state, widgetId, userId, invalidationVersion]);
  return <WidgetRoleContext.Provider value={value}>{children}</WidgetRoleContext.Provider>;
}

/**
 * Test-only account role-map seam for components that mount their own
 * {@link WidgetRoleProvider} (notably widget cards). Roles are explicit per
 * widget id; unlike the former sentinel implementation there is no wildcard and
 * no production branch that treats one static role as applicable to every widget.
 */
export function StaticWidgetRolesProvider({
  roles,
  children,
}: {
  readonly roles: Readonly<Record<string, Role>>;
  readonly children: ReactNode;
}) {
  const map = useMemo(() => new Map(Object.entries(roles)), [roles]);
  return (
    <WidgetRoleOverridesContext.Provider value={map}>
      {children}
    </WidgetRoleOverridesContext.Provider>
  );
}

/**
 * Returns the current widget's role state, or `null` when a widget-scoped
 * provider was not mounted. Consumers must treat no context as denied rather
 * than falling back to a session/global role.
 */
export function useWidgetRole(): WidgetRoleState | null {
  return useContext(WidgetRoleContext);
}

export interface AccountWidgetRolesState {
  /** Complete widget-id -> role map for the account; `null` while unresolved. */
  readonly roles: ReadonlyMap<string, Role> | null;
  readonly status: WidgetRoleStatus;
  readonly error: Error | null;
}

/**
 * Resolves the account-level widget-id -> role map for cross-widget surfaces
 * (Content hub, Overview) where no single widget scope exists.
 *
 * This is the same batched loader the per-widget providers use, so mounting it
 * alongside a grid of cards still costs one bounded account query — there is no
 * per-row fanout. Like widget-scoped resolution it fails closed: consumers must
 * treat `loading`/`error`/missing entries as denied. Server-side RLS remains
 * the authorization boundary.
 */
export function useAccountWidgetRoles(): AccountWidgetRolesState {
  const overrides = useContext(WidgetRoleOverridesContext);
  const { isAuthenticated, user } = useSession();
  const userId = user?.id ?? null;
  const [invalidationVersion, setInvalidationVersion] = useState(0);
  const [state, setState] = useState<AccountWidgetRolesState>({
    roles: null,
    status: 'loading',
    error: null,
  });

  useEffect(
    () => subscribeToWidgetRoleInvalidations(() => setInvalidationVersion((v) => v + 1)),
    [],
  );

  useEffect(() => {
    if (overrides) return; // Test seam: the explicit map below is authoritative.
    let current = true;

    if (!isAuthenticated || !userId) {
      setState({ roles: new Map(), status: 'ready', error: null });
      return () => {
        current = false;
      };
    }

    setState({ roles: null, status: 'loading', error: null });
    void fetchAccountWidgetRoles(userId)
      .then((roles) => {
        if (!current) return;
        setState({ roles, status: 'ready', error: null });
      })
      .catch((error: unknown) => {
        if (!current) return;
        setState({
          roles: null,
          status: 'error',
          error:
            error instanceof Error ? error : new Error('Failed to resolve widget memberships.'),
        });
      });

    return () => {
      current = false;
    };
  }, [overrides, isAuthenticated, userId, invalidationVersion]);

  return useMemo<AccountWidgetRolesState>(() => {
    if (overrides) return { roles: overrides, status: 'ready', error: null };
    return state;
  }, [overrides, state]);
}
