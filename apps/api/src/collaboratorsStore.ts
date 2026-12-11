/**
 * Supabase REST data-access for collaboration (WP-09), service-role + `fetch`-only
 * so it runs in Cloudflare Workers. Server-only — never ships to the browser.
 *
 * This bypasses RLS by design (service role); the handlers in `collaborators.ts`
 * re-enforce the permission model (owner-only management, accept-before-active,
 * ownership-transfer rules) before calling these primitives. The audit-log
 * inserts are immutable: there is no update/delete path here or in RLS.
 */
import type { Role, SubscriptionStatus, Tier } from '@announceit/types';
import { entitledTier } from '@announceit/billing';
import type { Env } from './env.js';
import { createPostgrestClient, type InsertAuditLogInput } from './postgrest.js';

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
interface CollaboratorRecord {
  readonly id: string;
  readonly widgetId: string;
  readonly userId: string;
  readonly role: Role;
  readonly accepted: boolean;
  readonly invitedAt: string;
  readonly acceptedAt: string | null;
}

/** Fields required to insert a collaborator (invite = `accepted: false`). */
interface InsertCollaboratorInput {
  readonly widgetId: string;
  readonly userId: string;
  readonly role: Role;
  readonly accepted: boolean;
  /** Set when inserting an already-active membership (e.g. demoted prior owner). */
  readonly acceptedAt: string | null;
}

/** Input for the atomic database-owned ownership-transfer transaction. */
export interface TransferWidgetOwnershipInput {
  readonly widgetId: string;
  readonly actorUserId: string;
  readonly newOwnerUserId: string;
  readonly confirmed: true;
}

/** Typed result returned by the ownership-transfer RPC. */
export interface TransferWidgetOwnershipResult {
  readonly widgetId: string;
  readonly previousOwnerId: string;
  readonly newOwnerId: string;
  readonly previousOwnerNewRole: Role;
  readonly collaboratorCount: number;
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
  /** Batch user lookup used to avoid one PostgREST subrequest per collaborator. */
  getUsersByIds(userIds: readonly string[]): Promise<UserRecord[]>;
  /** The widget owner's subscription tier (defaults to `free` when absent). */
  getOwnerTier(ownerId: string): Promise<Tier>;
  listCollaborators(widgetId: string): Promise<CollaboratorRecord[]>;
  getCollaborator(widgetId: string, userId: string): Promise<CollaboratorRecord | null>;
  insertCollaborator(input: InsertCollaboratorInput): Promise<CollaboratorRecord>;
  updateCollaboratorRole(id: string, role: Role): Promise<CollaboratorRecord>;
  acceptCollaborator(id: string, acceptedAt: string): Promise<CollaboratorRecord>;
  deleteCollaborator(id: string): Promise<void>;
  /**
   * Atomically transfers ownership, reconciles collaborator rows, enforces the
   * recipient's quotas, and writes the transfer audit row in one database
   * transaction. There is intentionally no separate setWidgetOwner primitive:
   * ownership must never change without the rest of this invariant.
   */
  transferWidgetOwnership(
    input: TransferWidgetOwnershipInput,
  ): Promise<TransferWidgetOwnershipResult>;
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

interface TransferOwnershipRpcRow {
  widget_id: string;
  previous_owner_id: string;
  new_owner_id: string;
  previous_owner_new_role: Role;
  collaborator_count: number;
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

/** Parses the single representation row returned by a collaborator mutation. */
async function collaboratorRepresentation(
  res: Response,
  action: string,
): Promise<CollaboratorRecord> {
  const rows = (await res.json()) as CollaboratorRow[];
  const row = rows[0];
  if (!row) throw new Error(`${action} returned no row`);
  return mapCollaborator(row);
}

/**
 * Builds the production {@link CollaboratorStore} backed by Supabase PostgREST
 * with the service-role key.
 *
 * @param env - Worker env exposing the Supabase URL + service-role key.
 */
export function createSupabaseCollaboratorStore(env: Env): CollaboratorStore {
  const postgrest = createPostgrestClient(env);

  return {
    async getWidget(widgetId) {
      const rows = await postgrest.getRows<WidgetRow>(
        `widgets?id=eq.${encodeURIComponent(widgetId)}&select=id,owner_id,name,deleted_at&limit=1`,
        'getWidget',
      );
      const row = rows[0];
      return row
        ? { id: row.id, ownerId: row.owner_id, name: row.name, deletedAt: row.deleted_at }
        : null;
    },

    async getUserByEmail(email) {
      const rows = await postgrest.getRows<UserRow>(
        `users?email=eq.${encodeURIComponent(email)}&select=id,email,display_name&limit=1`,
        'getUserByEmail',
      );
      const row = rows[0];
      return row ? mapUser(row) : null;
    },

    async getUserById(userId) {
      const rows = await postgrest.getRows<UserRow>(
        `users?id=eq.${encodeURIComponent(userId)}&select=id,email,display_name&limit=1`,
        'getUserById',
      );
      const row = rows[0];
      return row ? mapUser(row) : null;
    },

    async getUsersByIds(userIds) {
      const uniqueIds = [...new Set(userIds)];
      if (uniqueIds.length === 0) return [];
      const rows = await postgrest.getRows<UserRow>(
        `users?id=in.(${uniqueIds.map(encodeURIComponent).join(',')})` +
          `&select=id,email,display_name`,
        'getUsersByIds',
      );
      return rows.map(mapUser);
    },

    async getOwnerTier(ownerId) {
      const rows = await postgrest.getRows<{
        tier: Tier;
        status: SubscriptionStatus;
      }>(
        `subscriptions?user_id=eq.${encodeURIComponent(ownerId)}&select=tier,status&limit=1`,
        'getOwnerTier',
      );
      return rows[0] ? entitledTier(rows[0].tier, rows[0].status) : 'free';
    },

    async listCollaborators(widgetId) {
      const rows = await postgrest.getRows<CollaboratorRow>(
        `widget_collaborators?widget_id=eq.${encodeURIComponent(widgetId)}` +
          `&select=id,widget_id,user_id,role,accepted,invited_at,accepted_at&order=invited_at.asc`,
        'listCollaborators',
      );
      return rows.map(mapCollaborator);
    },

    async getCollaborator(widgetId, userId) {
      const rows = await postgrest.getRows<CollaboratorRow>(
        `widget_collaborators?widget_id=eq.${encodeURIComponent(widgetId)}` +
          `&user_id=eq.${encodeURIComponent(userId)}` +
          `&select=id,widget_id,user_id,role,accepted,invited_at,accepted_at&limit=1`,
        'getCollaborator',
      );
      const row = rows[0];
      return row ? mapCollaborator(row) : null;
    },

    async insertCollaborator(input) {
      const res = await postgrest.request(
        'widget_collaborators',
        'insertCollaborator',
        {
          method: 'POST',
          body: JSON.stringify({
            widget_id: input.widgetId,
            user_id: input.userId,
            role: input.role,
            accepted: input.accepted,
            accepted_at: input.acceptedAt,
          }),
        },
        { Prefer: 'return=representation' },
      );
      return collaboratorRepresentation(res, 'insertCollaborator');
    },

    async updateCollaboratorRole(id, role) {
      const res = await postgrest.request(
        `widget_collaborators?id=eq.${encodeURIComponent(id)}`,
        'updateCollaboratorRole',
        {
          method: 'PATCH',
          body: JSON.stringify({ role }),
        },
        { Prefer: 'return=representation' },
      );
      return collaboratorRepresentation(res, 'updateCollaboratorRole');
    },

    async acceptCollaborator(id, acceptedAt) {
      const res = await postgrest.request(
        `widget_collaborators?id=eq.${encodeURIComponent(id)}`,
        'acceptCollaborator',
        {
          method: 'PATCH',
          body: JSON.stringify({ accepted: true, accepted_at: acceptedAt }),
        },
        { Prefer: 'return=representation' },
      );
      return collaboratorRepresentation(res, 'acceptCollaborator');
    },

    async deleteCollaborator(id) {
      await postgrest.request(
        `widget_collaborators?id=eq.${encodeURIComponent(id)}`,
        'deleteCollaborator',
        { method: 'DELETE' },
      );
    },

    async transferWidgetOwnership(input) {
      const res = await postgrest.request(
        'rpc/transfer_widget_ownership',
        'transferWidgetOwnership',
        {
          method: 'POST',
          body: JSON.stringify({
            p_widget_id: input.widgetId,
            p_actor_user_id: input.actorUserId,
            p_new_owner_user_id: input.newOwnerUserId,
            p_confirmed: input.confirmed,
          }),
        },
      );
      const rows = (await res.json()) as TransferOwnershipRpcRow[];
      if (rows.length !== 1) {
        throw new Error(
          `transferWidgetOwnership returned ${rows.length} rows; expected exactly one`,
        );
      }
      const row = rows[0] as TransferOwnershipRpcRow;
      if (
        row.widget_id !== input.widgetId ||
        row.previous_owner_id !== input.actorUserId ||
        row.new_owner_id !== input.newOwnerUserId ||
        row.previous_owner_new_role !== 'editor' ||
        !Number.isInteger(row.collaborator_count) ||
        row.collaborator_count < 0
      ) {
        throw new Error('transferWidgetOwnership returned an invalid result row');
      }
      return {
        widgetId: row.widget_id,
        previousOwnerId: row.previous_owner_id,
        newOwnerId: row.new_owner_id,
        previousOwnerNewRole: row.previous_owner_new_role,
        collaboratorCount: row.collaborator_count,
      };
    },

    insertAuditLog: (input) => postgrest.insertAuditLog(input),
  };
}
