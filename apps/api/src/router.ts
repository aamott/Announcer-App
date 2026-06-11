/** Pure routing for the API worker; unit-testable without a Workers runtime. */
export type ApiRoute =
  | { readonly kind: 'preflight' }
  | { readonly kind: 'billing_status' }
  | { readonly kind: 'billing_subscription' }
  | { readonly kind: 'billing_payg' }
  | { readonly kind: 'health' }
  | { readonly kind: 'not_found' };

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
  return { kind: 'not_found' };
}
