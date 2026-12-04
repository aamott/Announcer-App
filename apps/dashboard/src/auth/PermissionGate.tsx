/**
 * Widget-scoped role-aware UI gate. Renders children only when the current
 * widget's server-resolved role holds the required capability. Falls back to
 * nothing (hidden) or a provided fallback.
 *
 * This consumes the shared @announceit/permissions matrix so UI gating and
 * server-side RLS stay in lockstep. The client decision is advisory; the server
 * still enforces authorization independently.
 */
import type { ReactNode } from 'react';
import type { Capability } from '@announceit/types';
import { can } from '@announceit/permissions';
import { useSession } from './SessionContext.js';
import { useWidgetRole } from './WidgetRoleContext.js';

export interface PermissionGateProps {
  readonly capability: Capability;
  readonly children: ReactNode;
  readonly fallback?: ReactNode;
}

export function PermissionGate({ capability, children, fallback = null }: PermissionGateProps) {
  const widgetRole = useWidgetRole();
  const { activeRole } = useSession();
  // Widget actions fail closed when membership is missing/loading/error. Billing
  // is account-scoped (not widget-scoped), so it remains the one intentional
  // session-level exception.
  const allowed = widgetRole?.role
    ? can(widgetRole.role, capability)
    : capability === 'billing.manage' && can(activeRole, capability);
  return <>{allowed ? children : fallback}</>;
}

/** Hook form for imperative checks (e.g. disabling a button). */
export function useCan(capability: Capability): boolean {
  const widgetRole = useWidgetRole();
  const { activeRole } = useSession();
  if (widgetRole?.role) return can(widgetRole.role, capability);
  return capability === 'billing.manage' && can(activeRole, capability);
}
