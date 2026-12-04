/** Server-side admin lookup handlers for WP-13. */
import type {
  AdminLookupResponse,
  AdminLookupResult,
  AdminSubscriptionLookupResult,
  AdminUserLookupResult,
  AdminWidgetLookupResult,
  SubscriptionStatus,
  Tier,
} from '@announceit/types';
import type { Env } from './env.js';

interface UserRow {
  readonly id: string;
  readonly email: string;
  readonly display_name: string | null;
  readonly email_verified: boolean;
  readonly is_admin: boolean;
  readonly created_at: string;
}

interface WidgetRow {
  readonly id: string;
  readonly owner_id: string;
  readonly type: string;
  readonly name: string;
  readonly created_at: string;
  readonly updated_at: string;
}

interface SubscriptionRow {
  readonly id: string;
  readonly user_id: string;
  readonly tier: Tier;
  readonly status: SubscriptionStatus;
  readonly stripe_subscription_id: string | null;
  readonly stripe_customer_id: string | null;
  readonly payg_enabled: boolean;
  readonly spending_cap_cents: number | null;
  readonly current_period_end: string;
}

export class AdminError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'AdminError';
  }
}

function headers(env: Env): Record<string, string> {
  return {
    apikey: env.SUPABASE_SERVICE_ROLE_KEY,
    Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
    'Content-Type': 'application/json',
  };
}

async function rest<T>(env: Env, path: string): Promise<T> {
  const res = await fetch(`${env.SUPABASE_URL}/rest/v1/${path}`, { headers: headers(env) });
  if (!res.ok) throw new Error(`Admin lookup failed: ${res.status}`);
  return (await res.json()) as T;
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function esc(value: string): string {
  return encodeURIComponent(value);
}

function uniqById<T extends { readonly id: string }>(rows: readonly T[]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const row of rows) {
    if (seen.has(row.id)) continue;
    seen.add(row.id);
    out.push(row);
  }
  return out;
}

function mapUser(row: UserRow): AdminUserLookupResult {
  return {
    kind: 'user',
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    emailVerified: row.email_verified,
    isAdmin: row.is_admin,
    createdAt: row.created_at,
  };
}

function mapWidget(row: WidgetRow, users: ReadonlyMap<string, UserRow>): AdminWidgetLookupResult {
  return {
    kind: 'widget',
    id: row.id,
    ownerId: row.owner_id,
    ownerEmail: users.get(row.owner_id)?.email ?? null,
    name: row.name,
    type: row.type,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapSubscription(
  row: SubscriptionRow,
  users: ReadonlyMap<string, UserRow>,
): AdminSubscriptionLookupResult {
  return {
    kind: 'subscription',
    id: row.id,
    userId: row.user_id,
    userEmail: users.get(row.user_id)?.email ?? null,
    tier: row.tier,
    status: row.status,
    stripeSubscriptionId: row.stripe_subscription_id,
    stripeCustomerId: row.stripe_customer_id,
    paygEnabled: row.payg_enabled,
    spendingCapCents: row.spending_cap_cents,
    currentPeriodEnd: row.current_period_end,
  };
}

async function loadUsersByIds(env: Env, ids: readonly string[]): Promise<Map<string, UserRow>> {
  const unique = [...new Set(ids)].filter(Boolean);
  if (unique.length === 0) return new Map();
  const rows = await rest<UserRow[]>(
    env,
    `users?id=in.(${unique.map(esc).join(',')})&select=id,email,display_name,email_verified,is_admin,created_at`,
  );
  return new Map(rows.map((row) => [row.id, row]));
}

async function findUsers(env: Env, query: string): Promise<UserRow[]> {
  const select = 'select=id,email,display_name,email_verified,is_admin,created_at&limit=10';
  if (isUuid(query)) {
    return rest<UserRow[]>(env, `users?id=eq.${esc(query)}&${select}`);
  }
  return rest<UserRow[]>(
    env,
    `users?or=(email.ilike.*${esc(query)}*,display_name.ilike.*${esc(query)}*)&${select}`,
  );
}

async function findWidgets(env: Env, query: string): Promise<WidgetRow[]> {
  const select = 'select=id,owner_id,type,name,created_at,updated_at&limit=10';
  if (isUuid(query)) {
    const rows = await Promise.all([
      rest<WidgetRow[]>(env, `widgets?id=eq.${esc(query)}&${select}`),
      rest<WidgetRow[]>(env, `widgets?owner_id=eq.${esc(query)}&${select}`),
    ]);
    return uniqById(rows.flat());
  }
  return rest<WidgetRow[]>(env, `widgets?name=ilike.*${esc(query)}*&${select}`);
}

async function findSubscriptions(env: Env, query: string): Promise<SubscriptionRow[]> {
  const select =
    'select=id,user_id,tier,status,stripe_subscription_id,stripe_customer_id,payg_enabled,spending_cap_cents,current_period_end&limit=10';
  if (isUuid(query)) {
    const rows = await Promise.all([
      rest<SubscriptionRow[]>(env, `subscriptions?id=eq.${esc(query)}&${select}`),
      rest<SubscriptionRow[]>(env, `subscriptions?user_id=eq.${esc(query)}&${select}`),
    ]);
    return uniqById(rows.flat());
  }
  return rest<SubscriptionRow[]>(
    env,
    `subscriptions?or=(stripe_subscription_id.ilike.*${esc(query)}*,stripe_customer_id.ilike.*${esc(query)}*)&${select}`,
  );
}

export async function requireAdmin(env: Env, userId: string): Promise<void> {
  const rows = await rest<Array<{ readonly is_admin: boolean }>>(
    env,
    `users?id=eq.${esc(userId)}&select=is_admin&limit=1`,
  );
  if (!rows[0]?.is_admin) throw new AdminError('Admin access required.', 403);
}

export async function lookupAdmin(
  env: Env,
  actorId: string,
  query: string,
): Promise<AdminLookupResponse> {
  const trimmed = query.trim();
  if (trimmed.length < 2) throw new AdminError('Enter at least 2 characters to search.', 400);

  await requireAdmin(env, actorId);

  const [users, widgets, subscriptions] = await Promise.all([
    findUsers(env, trimmed),
    findWidgets(env, trimmed),
    findSubscriptions(env, trimmed),
  ]);
  const relatedUsers = await loadUsersByIds(env, [
    ...widgets.map((row) => row.owner_id),
    ...subscriptions.map((row) => row.user_id),
  ]);

  const results: AdminLookupResult[] = [
    ...users.map(mapUser),
    ...widgets.map((row) => mapWidget(row, relatedUsers)),
    ...subscriptions.map((row) => mapSubscription(row, relatedUsers)),
  ];

  return { query: trimmed, results };
}
