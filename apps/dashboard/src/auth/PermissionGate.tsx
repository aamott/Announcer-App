/**
 * Role-aware UI gate. Renders children only when the active role holds the
 * required capability. Falls back to nothing (hidden) or a provided fallback.
 *
 * This consumes the shared @announceit/permissions matrix so UI gating and
 * server-side RLS stay in lockstep. The client decision is advisory; the server
 * still enforces authorization independently.
 */
import type { ReactNode } from 'react';
import type { Capability } from '@announceit/types';
import { can } from '@announceit/permissions';
import { useSession } from './SessionContext.js';

export interface PermissionGateProps {
  readonly capability: Capability;
  readonly children: ReactNode;
  readonly fallback?: ReactNode;
}

export function PermissionGate({ capability, children, fallback = null }: PermissionGateProps) {
  const { activeRole } = useSession();
  return <>{can(activeRole, capability) ? children : fallback}</>;
}

/** Hook form for imperative checks (e.g. disabling a button). */
export function useCan(capability: Capability): boolean {
  const { activeRole } = useSession();
  return can(activeRole, capability);
}
