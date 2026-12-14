/** Pure routing for the API worker; unit-testable without a Workers runtime. */
export type ApiRoute =
  | { readonly kind: 'preflight' }
  | { readonly kind: 'billing_status' }
  | { readonly kind: 'billing_subscription' }
  | { readonly kind: 'billing_checkout' }
  | { readonly kind: 'billing_portal' }
  | { readonly kind: 'billing_payg' }
  // Stripe webhook: unauthenticated but signature-verified (handled before auth).
  | { readonly kind: 'billing_webhook' }
  // Collaboration (WP-09). `widgetId`/`userId` are captured path params.
  | { readonly kind: 'collaborators_list'; readonly widgetId: string }
  | { readonly kind: 'collaborator_invite'; readonly widgetId: string }
  | { readonly kind: 'collaborator_accept'; readonly widgetId: string }
  | { readonly kind: 'collaborator_role'; readonly widgetId: string; readonly userId: string }
  | { readonly kind: 'collaborator_remove'; readonly widgetId: string; readonly userId: string }
  | {
      readonly kind: 'ownership_transfer' | 'ownership_review' | 'ownership_respond';
      readonly widgetId: string;
    }
  | { readonly kind: 'widget_membership'; readonly widgetId: string }
  | { readonly kind: 'widget_callout'; readonly widgetId: string }
  // Widget lifecycle (owner-only): activate/draft/archive/delete transitions.
  | { readonly kind: 'widget_lifecycle'; readonly widgetId: string }
  // Admin lookup (WP-13). Query is passed via `?q=`.
  | { readonly kind: 'admin_lookup' }
  | { readonly kind: 'health' }
  | {
      readonly kind: 'invitation_review' | 'invitation_accept' | 'invitation_decline';
      readonly token: string;
    }
  | {
      readonly kind: 'invitation_manage';
      readonly widgetId: string;
      readonly invitationId: string;
      readonly action: 'link' | 'resend' | 'role' | 'revoke';
    }
  | { readonly kind: 'not_found' };

/** Splits a pathname into non-empty, URL-decoded segments, or `null` on malformed encoding. */
function segments(pathname: string): string[] | null {
  try {
    return pathname
      .split('/')
      .filter(Boolean)
      .map((s) => decodeURIComponent(s));
  } catch {
    return null;
  }
}

/**
 * Resolves the collaboration routes nested under `/widgets/:widgetId/...`.
 *
 * @param method - HTTP method.
 * @param parts - Path segments starting at `widgets`.
 * @returns The matching {@link ApiRoute}, or `not_found`.
 */
function resolveWidgetRoute(method: string, parts: string[]): ApiRoute {
  // parts = ['widgets', widgetId, ...rest]
  const widgetId = parts[1];
  if (!widgetId) return { kind: 'not_found' };
  const rest = parts.slice(2);

  if (rest.length === 1 && rest[0] === 'callout' && method === 'PATCH') {
    return { kind: 'widget_callout', widgetId };
  }

  if (rest[0] === 'invitations' && rest[1]) {
    const invitationId = rest[1];
    const action = rest[2];
    if (rest.length === 3 && action === 'link' && method === 'GET') {
      return { kind: 'invitation_manage', widgetId, invitationId, action };
    }
    if (rest.length === 3 && action === 'resend' && method === 'POST') {
      return { kind: 'invitation_manage', widgetId, invitationId, action };
    }
    if (rest.length === 2 && (method === 'PATCH' || method === 'DELETE')) {
      return {
        kind: 'invitation_manage',
        widgetId,
        invitationId,
        action: method === 'PATCH' ? 'role' : 'revoke',
      };
    }
  }

  // /widgets/:id/membership
  if (rest.length === 1 && rest[0] === 'membership' && method === 'GET') {
    return { kind: 'widget_membership', widgetId };
  }
  // /widgets/:id/ownership
  if (rest[0] === 'ownership') {
    if (rest.length === 1 && method === 'POST') return { kind: 'ownership_transfer', widgetId };
    if (rest.length === 1 && method === 'GET') return { kind: 'ownership_review', widgetId };
    if (rest.length === 2 && rest[1] === 'respond' && method === 'POST')
      return { kind: 'ownership_respond', widgetId };
  }
  // /widgets/:id/lifecycle
  if (rest.length === 1 && rest[0] === 'lifecycle' && method === 'POST') {
    return { kind: 'widget_lifecycle', widgetId };
  }
  // /widgets/:id/collaborators[...]
  if (rest[0] === 'collaborators') {
    if (rest.length === 1) {
      if (method === 'GET') return { kind: 'collaborators_list', widgetId };
      if (method === 'POST') return { kind: 'collaborator_invite', widgetId };
      return { kind: 'not_found' };
    }
    if (rest.length === 2) {
      const second = rest[1];
      if (second === undefined) return { kind: 'not_found' };
      // 'accept' is a reserved action segment; anything else is a user id.
      if (second === 'accept') {
        return method === 'POST'
          ? { kind: 'collaborator_accept', widgetId }
          : { kind: 'not_found' };
      }
      if (method === 'PATCH') return { kind: 'collaborator_role', widgetId, userId: second };
      if (method === 'DELETE') return { kind: 'collaborator_remove', widgetId, userId: second };
      return { kind: 'not_found' };
    }
  }
  return { kind: 'not_found' };
}

/**
 * Resolves method + path into an API route.
 *
 * @param method - HTTP method.
 * @param pathname - URL pathname.
 */
export function resolveRoute(method: string, pathname: string): ApiRoute {
  if (method === 'OPTIONS') return { kind: 'preflight' };
  if (pathname === '/health' && method === 'GET') return { kind: 'health' };
  if (pathname === '/billing/status' && method === 'GET') return { kind: 'billing_status' };
  if (pathname === '/billing/subscription' && method === 'POST') {
    return { kind: 'billing_subscription' };
  }
  if (pathname === '/billing/payg' && method === 'POST') return { kind: 'billing_payg' };
  if (pathname === '/billing/checkout' && method === 'POST') return { kind: 'billing_checkout' };
  if (pathname === '/billing/portal' && method === 'POST') return { kind: 'billing_portal' };
  if (pathname === '/billing/webhook' && method === 'POST') return { kind: 'billing_webhook' };
  if (pathname === '/admin/lookup' && method === 'GET') return { kind: 'admin_lookup' };

  const parts = segments(pathname);
  if (parts?.[0] === 'widgets') return resolveWidgetRoute(method, parts);
  if (parts?.[0] === 'invites' && parts[1]) {
    const token = parts[1];
    if (parts.length === 2 && method === 'GET') return { kind: 'invitation_review', token };
    if (parts.length === 3 && method === 'POST') {
      if (parts[2] === 'accept') return { kind: 'invitation_accept', token };
      if (parts[2] === 'decline') return { kind: 'invitation_decline', token };
    }
  }

  return { kind: 'not_found' };
}
