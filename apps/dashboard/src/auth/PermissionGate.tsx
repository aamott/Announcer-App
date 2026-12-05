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
  return <>{useCan(capability) ? children : fallback}</>;
}

/** Hook form for imperative checks (e.g. disabling a button). */
export function useCan(capability: Capability): boolean {
  const widgetRole = useWidgetRole();
  const { isAuthenticated } = useSession();
  // Billing belongs to the signed-in account rather than to whichever widget is
  // being viewed. Every dashboard account owner can inspect/manage their own
  // billing even when they are only a viewer on somebody else's widget.
  if (capability === 'billing.manage') return isAuthenticated;
  // Widget actions fail closed when membership is absent, loading, or errored.
  return widgetRole?.status === 'ready' && widgetRole.role
    ? can(widgetRole.role, capability)
    : false;
}
