/**
 * Supabase REST data-access for collaboration (WP-09), service-role + `fetch`-only
 * so it runs in Cloudflare Workers. Server-only — never ships to the browser.
 *
 * This bypasses RLS by design (service role); the handlers in `collaborators.ts`
 * re-enforce the permission model (owner-only management, accept-before-active,
 * ownership-transfer rules) before calling these primitives. The audit-log
 * inserts are immutable: there is no update/delete path here or in RLS.
 */
import type { AuditAction, Role, Tier } from '@announceit/types';
import type { Env } from './env.js';

/** Minimal widget shape needed for collaboration decisions. */
export interface WidgetRecord {
  readonly id: string;
  readonly ownerId: string;
  readonly name: string;
  /** Soft-delete tombstone. Null means the widget is still customer-manageable. */
  readonly deletedAt: string | null;
}

/** Minimal user shape needed to render + email collaborators. */
export interface UserRecord {
  readonly id: string;
  readonly email: string;
  readonly displayName: string | null;
}

/** A `widget_collaborators` row mapped to camelCase. */
export interface CollaboratorRecord {
  readonly id: string;
  readonly widgetId: string;
  readonly userId: string;
  readonly role: Role;
  readonly accepted: boolean;
  readonly invitedAt: string;
  readonly acceptedAt: string | null;
}

/** Fields required to insert a collaborator (invite = `accepted: false`). */
export interface InsertCollaboratorInput {
  readonly widgetId: string;
  readonly userId: string;
  readonly role: Role;
  readonly accepted: boolean;
  /** Set when inserting an already-active membership (e.g. demoted prior owner). */
  readonly acceptedAt: string | null;
}

/** Fields for an immutable audit-log insert. */
export interface InsertAuditLogInput {
  readonly widgetId: string;
  readonly actorUserId: string;
  readonly action: AuditAction;
  readonly metadata: Record<string, unknown>;
}

/**
 * Persistence boundary for collaboration. Implemented by
 * {@link createSupabaseCollaboratorStore} in production and by an in-memory fake
 * in tests, so the handlers run without a database or network.
 */
export interface CollaboratorStore {
  getWidget(widgetId: string): Promise<WidgetRecord | null>;
  getUserByEmail(email: string): Promise<UserRecord | null>;
  getUserById(userId: string): Promise<UserRecord | null>;
  /** The widget owner's subscription tier (defaults to `free` when absent). */
  getOwnerTier(ownerId: string): Promise<Tier>;
  listCollaborators(widgetId: string): Promise<CollaboratorRecord[]>;
  getCollaborator(widgetId: string, userId: string): Promise<CollaboratorRecord | null>;
  insertCollaborator(input: InsertCollaboratorInput): Promise<CollaboratorRecord>;
  updateCollaboratorRole(id: string, role: Role): Promise<CollaboratorRecord>;
  acceptCollaborator(id: string, acceptedAt: string): Promise<CollaboratorRecord>;
  deleteCollaborator(id: string): Promise<void>;
  setWidgetOwner(widgetId: string, newOwnerId: string): Promise<void>;
  insertAuditLog(input: InsertAuditLogInput): Promise<void>;
}

/** Shapes of the raw PostgREST rows. */
interface WidgetRow {
  id: string;
  owner_id: string;
  name: string;
  deleted_at: string | null;
}
interface UserRow {
  id: string;
  email: string;
  display_name: string | null;
}
interface CollaboratorRow {
  id: string;
  widget_id: string;
  user_id: string;
  role: Role;
  accepted: boolean;
  invited_at: string;
  accepted_at: string | null;
}

function mapCollaborator(row: CollaboratorRow): CollaboratorRecord {
  return {
    id: row.id,
    widgetId: row.widget_id,
    userId: row.user_id,
    role: row.role,
    accepted: row.accepted,
    invitedAt: row.invited_at,
    acceptedAt: row.accepted_at,
  };
}

function mapUser(row: UserRow): UserRecord {
  return { id: row.id, email: row.email, displayName: row.display_name };
}

/**
 * Builds the production {@link CollaboratorStore} backed by Supabase PostgREST
 * with the service-role key.
 *
 * @param env - Worker env exposing the Supabase URL + service-role key.
 */
export function createSupabaseCollaboratorStore(env: Env): CollaboratorStore {
  const base = env.SUPABASE_URL.replace(/\/$/, '');

  /** Builds the service-role auth headers (optionally with extras). */
  function headers(extra: Record<string, string> = {}): Record<string, string> {
    return {
      apikey: env.SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
      'Content-Type': 'application/json',
      ...extra,
    };
  }

  /** GETs rows from a PostgREST query path, throwing on a non-OK response. */
  async function getRows<T>(query: string, action: string): Promise<T[]> {
    const res = await fetch(`${base}/rest/v1/${query}`, { headers: headers() });
    if (!res.ok) throw new Error(`${action} failed: ${res.status}`);
    return (await res.json()) as T[];
  }

  return {
    async getWidget(widgetId) {
      const rows = await getRows<WidgetRow>(
        `widgets?id=eq.${encodeURIComponent(widgetId)}&select=id,owner_id,name,deleted_at&limit=1`,
        'getWidget',
      );
      const row = rows[0];
      return row
        ? { id: row.id, ownerId: row.owner_id, name: row.name, deletedAt: row.deleted_at }
        : null;
    },

    async getUserByEmail(email) {
      const rows = await getRows<UserRow>(
        `users?email=eq.${encodeURIComponent(email)}&select=id,email,display_name&limit=1`,
        'getUserByEmail',
      );
      const row = rows[0];
      return row ? mapUser(row) : null;
    },

    async getUserById(userId) {
      const rows = await getRows<UserRow>(
        `users?id=eq.${userId}&select=id,email,display_name&limit=1`,
        'getUserById',
      );
      const row = rows[0];
      return row ? mapUser(row) : null;
    },

    async getOwnerTier(ownerId) {
      const rows = await getRows<{ tier: Tier }>(
        `subscriptions?user_id=eq.${ownerId}&select=tier&limit=1`,
        'getOwnerTier',
      );
      return rows[0]?.tier ?? 'free';
    },

    async listCollaborators(widgetId) {
      const rows = await getRows<CollaboratorRow>(
        `widget_collaborators?widget_id=eq.${widgetId}` +
          `&select=id,widget_id,user_id,role,accepted,invited_at,accepted_at&order=invited_at.asc`,
        'listCollaborators',
      );
      return rows.map(mapCollaborator);
    },

    async getCollaborator(widgetId, userId) {
      const rows = await getRows<CollaboratorRow>(
        `widget_collaborators?widget_id=eq.${widgetId}&user_id=eq.${userId}` +
          `&select=id,widget_id,user_id,role,accepted,invited_at,accepted_at&limit=1`,
        'getCollaborator',
      );
      const row = rows[0];
      return row ? mapCollaborator(row) : null;
    },

    async insertCollaborator(input) {
      const res = await fetch(`${base}/rest/v1/widget_collaborators`, {
        method: 'POST',
        headers: headers({ Prefer: 'return=representation' }),
        body: JSON.stringify({
          widget_id: input.widgetId,
          user_id: input.userId,
          role: input.role,
          accepted: input.accepted,
          accepted_at: input.acceptedAt,
        }),
      });
      if (!res.ok) throw new Error(`insertCollaborator failed: ${res.status}`);
      const rows = (await res.json()) as CollaboratorRow[];
      const row = rows[0];
      if (!row) throw new Error('insertCollaborator returned no row');
      return mapCollaborator(row);
    },

    async updateCollaboratorRole(id, role) {
      const res = await fetch(`${base}/rest/v1/widget_collaborators?id=eq.${id}`, {
        method: 'PATCH',
        headers: headers({ Prefer: 'return=representation' }),
        body: JSON.stringify({ role }),
      });
      if (!res.ok) throw new Error(`updateCollaboratorRole failed: ${res.status}`);
      const rows = (await res.json()) as CollaboratorRow[];
      const row = rows[0];
      if (!row) throw new Error('updateCollaboratorRole returned no row');
      return mapCollaborator(row);
    },

    async acceptCollaborator(id, acceptedAt) {
      const res = await fetch(`${base}/rest/v1/widget_collaborators?id=eq.${id}`, {
        method: 'PATCH',
        headers: headers({ Prefer: 'return=representation' }),
        body: JSON.stringify({ accepted: true, accepted_at: acceptedAt }),
      });
      if (!res.ok) throw new Error(`acceptCollaborator failed: ${res.status}`);
      const rows = (await res.json()) as CollaboratorRow[];
      const row = rows[0];
      if (!row) throw new Error('acceptCollaborator returned no row');
      return mapCollaborator(row);
    },

    async deleteCollaborator(id) {
      const res = await fetch(`${base}/rest/v1/widget_collaborators?id=eq.${id}`, {
        method: 'DELETE',
        headers: headers(),
      });
      if (!res.ok) throw new Error(`deleteCollaborator failed: ${res.status}`);
    },

    async setWidgetOwner(widgetId, newOwnerId) {
      const res = await fetch(`${base}/rest/v1/widgets?id=eq.${widgetId}`, {
        method: 'PATCH',
        headers: headers(),
        body: JSON.stringify({ owner_id: newOwnerId, updated_at: new Date().toISOString() }),
      });
      if (!res.ok) throw new Error(`setWidgetOwner failed: ${res.status}`);
    },

    async insertAuditLog(input) {
      const res = await fetch(`${base}/rest/v1/audit_logs`, {
        method: 'POST',
        headers: headers(),
        body: JSON.stringify({
          widget_id: input.widgetId,
          actor_user_id: input.actorUserId,
          action: input.action,
          metadata: input.metadata,
        }),
      });
      if (!res.ok) throw new Error(`insertAuditLog failed: ${res.status}`);
    },
  };
}
