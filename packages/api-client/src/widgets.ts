/**
 * Typed widget data-access for the dashboard (WP-07).
 *
 * All widget CRUD goes through the browser Supabase client; Row Level Security
 * (migrations 0001/0002) is the authoritative authorization layer. These helpers
 * never bypass RLS — they run with the caller's anon session, so a denied write
 * surfaces as a Supabase error rather than silently succeeding.
 *
 * The functions are pure data-access (they take an explicit `SupabaseClient`),
 * which keeps them framework-agnostic and unit-testable with a fake client.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  ROLES,
  type Role,
  type Widget,
  type WidgetConfig,
  type WidgetType,
} from '@announceit/types';
import { mapWidget, type WidgetRow } from './mappers.js';

/** Table + column list reused by every query so the row shape stays in sync. */
const WIDGETS_TABLE = 'widgets';
const WIDGET_COLUMNS =
  'id, owner_id, type, name, config, status, deleted_at, first_served_at, created_at, updated_at';

/**
 * Returns the default {@link WidgetConfig} persisted for a brand-new widget.
 *
 * Mirrors the DB column default in `supabase/migrations/20261207230844_init.sql`. Shared
 * by the runtime and the Widget Designer (WP-16); see plans/suggestions/widget-designer.md.
 */
export function defaultWidgetConfig(): WidgetConfig {
  return {
    themeId: 'default',
    tokens: {},
    customCss: null,
    maxItems: null,
    // Restricted widgets disappear unless their owner deliberately adds copy.
    restrictedMessage: null,
  };
}

/** Input required to create a widget. `type`/`config` fall back to sensible defaults. */
export interface CreateWidgetInput {
  /** Owner user id; RLS requires this to equal `auth.uid()`. */
  readonly ownerId: string;
  readonly name: string;
  readonly type?: WidgetType;
  readonly config?: WidgetConfig;
}

/**
 * Throws a descriptive error when a Supabase call fails.
 *
 * @param error - The `{ message }` error returned by supabase-js, if any.
 * @param action - Human-readable description used in the thrown message.
 */
function assertNoError(error: { message: string } | null, action: string): void {
  if (error) {
    throw new Error(`Failed to ${action}: ${error.message}`);
  }
}

/**
 * Lists widgets visible to the current user (owned + accepted collaborations),
 * newest first. Visibility is enforced by RLS, not by this query.
 */
export async function listWidgets(client: SupabaseClient): Promise<Widget[]> {
  const { data, error } = await client
    .from(WIDGETS_TABLE)
    .select(WIDGET_COLUMNS)
    // RLS already hides tombstones; this filter is fail-closed defense in depth.
    .is('deleted_at', null)
    .order('created_at', { ascending: false });
  assertNoError(error, 'load widgets');
  return ((data ?? []) as WidgetRow[]).map(mapWidget);
}

/** A widget id paired with the current user's effective, accepted role on it. */
export interface WidgetRoleAssignment {
  readonly widgetId: string;
  readonly role: Role;
}

interface OwnedWidgetIdRow {
  readonly id: string;
}

interface CollaboratorRoleRow {
  readonly widget_id: string;
  readonly role: string;
  readonly accepted: boolean;
}

/**
 * Resolves all widget roles for one account in two bounded queries rather than
 * one membership request per widget.
 *
 * Ownership comes from `widgets.owner_id`; collaborator access comes only from
 * accepted `widget_collaborators` rows. Both queries run as the caller, so RLS
 * remains authoritative. Owners are applied last in the unlikely event that a
 * stale collaborator row also exists for the same widget.
 */
export async function listWidgetRoleAssignments(
  client: SupabaseClient,
  userId: string,
): Promise<WidgetRoleAssignment[]> {
  const [owned, collaborating] = await Promise.all([
    client.from(WIDGETS_TABLE).select('id').eq('owner_id', userId).is('deleted_at', null),
    client
      .from('widget_collaborators')
      // Join once rather than fanning out per widget. The inner join + tombstone
      // filter suppresses stale collaborator roles for soft-deleted widgets while
      // preserving the accepted-row authorization checks below. RLS remains
      // authoritative and fail-closed.
      .select('widget_id, role, accepted, widgets!inner(deleted_at)')
      .eq('user_id', userId)
      .is('widgets.deleted_at', null),
  ]);
  assertNoError(owned.error, 'load owned widget roles');
  assertNoError(collaborating.error, 'load collaborator widget roles');

  const roles = new Map<string, Role>();
  for (const row of (collaborating.data ?? []) as CollaboratorRoleRow[]) {
    if (row.accepted && (ROLES as readonly string[]).includes(row.role)) {
      roles.set(row.widget_id, row.role as Role);
    }
  }
  for (const row of (owned.data ?? []) as OwnedWidgetIdRow[]) {
    roles.set(row.id, 'owner');
  }
  return [...roles.entries()].map(([widgetId, role]) => ({ widgetId, role }));
}

/** Fetches a single widget by id, or `null` when not found / not permitted. */
export async function getWidget(client: SupabaseClient, id: string): Promise<Widget | null> {
  const { data, error } = await client
    .from(WIDGETS_TABLE)
    .select(WIDGET_COLUMNS)
    .eq('id', id)
    .is('deleted_at', null)
    .maybeSingle();
  assertNoError(error, 'load widget');
  return data ? mapWidget(data as WidgetRow) : null;
}

/**
 * Counts widgets OWNED by a user (collaborations excluded). Used for per-tier
 * widget-cap enforcement, which must count ownership rather than visibility.
 */
export async function countOwnedWidgets(client: SupabaseClient, ownerId: string): Promise<number> {
  const { count, error } = await client
    .from(WIDGETS_TABLE)
    .select('id', { count: 'exact', head: true })
    .eq('owner_id', ownerId)
    .is('deleted_at', null);
  assertNoError(error, 'count widgets');
  return count ?? 0;
}

/** Persists a new widget row and returns the created widget. */
export async function createWidget(
  client: SupabaseClient,
  input: CreateWidgetInput,
): Promise<Widget> {
  const { data, error } = await client
    .from(WIDGETS_TABLE)
    .insert({
      owner_id: input.ownerId,
      type: input.type ?? 'announcement',
      name: input.name,
      config: input.config ?? defaultWidgetConfig(),
    })
    .select(WIDGET_COLUMNS)
    .single();
  assertNoError(error, 'create widget');
  return mapWidget(data as WidgetRow);
}

/** Thrown when repeated compare-and-swap retries keep losing to concurrent writes. */
export class WidgetConfigConflictError extends Error {
  constructor() {
    super(
      'Widget configuration changed in another session. Reload the latest values and try again.',
    );
    this.name = 'WidgetConfigConflictError';
  }
}

const CONFIG_WRITE_ATTEMPTS = 3;

/** Structural equality for the plain JSON values stored in WidgetConfig. */
function jsonEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  // Missing and null are the same persisted WidgetConfig contract for the
  // nullable behavior fields (`restrictedMessage`, and legacy absent
  // `maxItems`); treating them as different would make a designer save claim
  // keys it does not own and overwrite a concurrent Settings value with null.
  const aEmpty = a === null || a === undefined;
  const bEmpty = b === null || b === undefined;
  if (aEmpty || bEmpty) return aEmpty && bEmpty;
  if (typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    return (
      Array.isArray(a) &&
      Array.isArray(b) &&
      a.length === b.length &&
      a.every((value, index) => jsonEqual(value, b[index]))
    );
  }
  const aRecord = a as Record<string, unknown>;
  const bRecord = b as Record<string, unknown>;
  const aKeys = Object.keys(aRecord);
  const bKeys = Object.keys(bRecord);
  return (
    aKeys.length === bKeys.length &&
    aKeys.every((key) => Object.hasOwn(bRecord, key) && jsonEqual(aRecord[key], bRecord[key]))
  );
}

function asConfigRecord(config: WidgetConfig): Record<string, unknown> {
  return config as unknown as Record<string, unknown>;
}

/** Top-level config fields the caller actually changed relative to its loaded snapshot. */
function changedConfigKeys(base: WidgetConfig, desired: WidgetConfig): string[] {
  const baseRecord = asConfigRecord(base);
  const desiredRecord = asConfigRecord(desired);
  return Array.from(new Set([...Object.keys(baseRecord), ...Object.keys(desiredRecord)])).filter(
    (key) => !jsonEqual(baseRecord[key], desiredRecord[key]),
  );
}

/** Applies only the caller-owned changed fields onto the latest upstream document. */
function mergeConfigPatch(
  latest: WidgetConfig,
  desired: WidgetConfig,
  patchKeys: readonly string[],
): WidgetConfig {
  const merged = { ...asConfigRecord(latest) };
  const desiredRecord = asConfigRecord(desired);
  for (const key of patchKeys) {
    if (Object.hasOwn(desiredRecord, key)) merged[key] = desiredRecord[key];
    else delete merged[key];
  }
  return merged as unknown as WidgetConfig;
}

/**
 * Writes `config` only if the database document still exactly equals `baseConfig`.
 *
 * The whole JSONB document is the compare token rather than `updated_at`: it is
 * precise for the data being protected, cannot collide because of timestamp
 * granularity or client clock skew, and PostgreSQL jsonb equality ignores key
 * order. A zero-row result is a conflict/missing-row signal, not an error.
 */
async function writeConfigCas(
  client: SupabaseClient,
  id: string,
  config: WidgetConfig,
  baseConfig: WidgetConfig,
): Promise<Widget | null> {
  const { data, error } = await client
    .from(WIDGETS_TABLE)
    .update({ config, updated_at: new Date().toISOString() })
    .eq('id', id)
    .eq('config', JSON.stringify(baseConfig))
    .select(WIDGET_COLUMNS)
    .maybeSingle();
  assertNoError(error, 'update widget config');
  return data ? mapWidget(data as WidgetRow) : null;
}

/**
 * Persists widget configuration while preserving fields owned by other surfaces.
 *
 * Settings edits only `maxItems`/`restrictedMessage`; the designer edits only
 * `themeId`/`tokens`/`customCss`. Both pass the complete config they edited plus
 * the snapshot it was derived from. The first write is an optimistic
 * compare-and-swap against that snapshot. If an upstream write wins the race,
 * the helper refetches once per retry, reapplies only the caller-changed
 * top-level fields onto the latest document, and tries again. Unrelated upstream
 * fields therefore survive instead of being silently resurrected from a stale
 * whole-document snapshot. Repeated contention fails loudly rather than spinning.
 *
 * RLS remains the authorization boundary; no server-side merge RPC or elevated
 * privilege is introduced. `baseConfig` must be the exact config object whose
 * values were presented to the user when editing began.
 */
export async function updateWidgetConfig(
  client: SupabaseClient,
  id: string,
  config: WidgetConfig,
  baseConfig: WidgetConfig,
): Promise<Widget> {
  const patchKeys = changedConfigKeys(baseConfig, config);
  let latestBase = baseConfig;
  let desired = config;

  for (let attempt = 0; attempt < CONFIG_WRITE_ATTEMPTS; attempt += 1) {
    const saved = await writeConfigCas(client, id, desired, latestBase);
    if (saved) return saved;

    const latest = await getWidget(client, id);
    if (!latest) {
      throw new Error('Failed to update widget config: widget is unavailable or access changed.');
    }
    desired = mergeConfigPatch(latest.config, config, patchKeys);
    latestBase = latest.config;
  }

  throw new WidgetConfigConflictError();
}

/** Renames a widget and returns the updated row. */
export async function renameWidget(
  client: SupabaseClient,
  id: string,
  name: string,
): Promise<Widget> {
  const { data, error } = await client
    .from(WIDGETS_TABLE)
    .update({ name, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select(WIDGET_COLUMNS)
    .single();
  assertNoError(error, 'rename widget');
  return mapWidget(data as WidgetRow);
}

/**
 * Clones a widget: copies its type + config into a new widget owned by
 * `ownerId`, with a "Copy of …" name. The clone starts with no announcements.
 *
 * @param client - Supabase client.
 * @param sourceId - Id of the widget to copy.
 * @param ownerId - Owner of the new widget (RLS requires `auth.uid()`).
 */
export async function cloneWidget(
  client: SupabaseClient,
  sourceId: string,
  ownerId: string,
): Promise<Widget> {
  const source = await getWidget(client, sourceId);
  if (!source) {
    throw new Error('Failed to clone widget: source widget not found.');
  }
  return createWidget(client, {
    ownerId,
    name: `Copy of ${source.name}`,
    type: source.type,
    config: source.config,
  });
}
