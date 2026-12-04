/**
 * Account-level widget role resolution for dashboard permission checks.
 *
 * Widget CRUD already runs through the browser Supabase client under RLS, so
 * role discovery does the same. One account load is two bounded queries (owned
 * widgets + accepted collaborator rows), regardless of how many cards mount;
 * concurrent consumers share the same in-flight/cached promise. This avoids the
 * former one-API-request-per-card fanout while keeping RLS authoritative.
 */
import type { MembershipView, Role } from '@announceit/types';
import { listWidgetRoleAssignments } from '@announceit/api-client';
import { api } from '../api/client.js';
import { getDashboardSupabase } from './supabaseClient.js';

interface RoleRequest {
  readonly generation: number;
  readonly createdAt: number;
  readonly promise: Promise<ReadonlyMap<string, Role>>;
}

/**
 * Short reuse window for newly mounted scopes. Local mutations invalidate
 * immediately; external role changes converge when a scope remounts after this.
 */
const ROLE_CACHE_TTL_MS = 30_000;

const requests = new Map<string, RoleRequest>();
const listeners = new Set<() => void>();
let generation = 0;

function requireClient() {
  const client = getDashboardSupabase();
  if (!client) {
    throw new Error(
      'Widget role storage is not configured. Set VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY.',
    );
  }
  return client;
}

function isFresh(request: RoleRequest): boolean {
  return request.generation === generation && Date.now() - request.createdAt < ROLE_CACHE_TTL_MS;
}

/**
 * Returns the complete widget-id -> role map for an authenticated account.
 *
 * The resolved promise is retained briefly so sibling cards and later detail
 * routes reuse it. Failed loads are evicted, allowing a subsequent provider to
 * retry instead of caching an authorization error forever.
 */
export function fetchAccountWidgetRoles(userId: string): Promise<ReadonlyMap<string, Role>> {
  const cached = requests.get(userId);
  if (cached && isFresh(cached)) return cached.promise;

  const requestGeneration = generation;
  const promise = listWidgetRoleAssignments(requireClient(), userId)
    .then((assignments) => new Map(assignments.map(({ widgetId, role }) => [widgetId, role])))
    .catch((error: unknown) => {
      const current = requests.get(userId);
      if (current?.promise === promise) requests.delete(userId);
      throw error;
    });

  requests.set(userId, {
    generation: requestGeneration,
    createdAt: Date.now(),
    promise,
  });
  return promise;
}

/** Resolves one widget role from the shared account-level result. */
export async function fetchWidgetRole(widgetId: string, userId: string): Promise<Role | null> {
  const roles = await fetchAccountWidgetRoles(userId);
  return roles.get(widgetId) ?? null;
}

/**
 * Invalidates cached roles and notifies mounted providers to resolve again.
 * Mutation layers call this after creating/cloning widgets or changing sharing;
 * the notification is what prevents a stale owner role from remaining visible.
 */
export function invalidateWidgetRoles(userId?: string): void {
  generation += 1;
  if (userId) requests.delete(userId);
  else requests.clear();
  for (const listener of listeners) listener();
}

/** Subscribes to role-cache invalidation. Returns an unsubscribe function. */
export function subscribeToWidgetRoleInvalidations(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * Returns the API worker's membership status for one widget, including pending
 * invitation state. This endpoint remains necessary for the Sharing tab; role
 * gates use the batch Supabase resolution above instead.
 */
export function fetchWidgetMembership(widgetId: string): Promise<MembershipView> {
  return api.get<MembershipView>(`/widgets/${encodeURIComponent(widgetId)}/membership`);
}
