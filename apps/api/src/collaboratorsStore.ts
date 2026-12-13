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
import {
  mapNotificationRow,
  type CreateNotificationInput,
  type NotificationRecord,
  type NotificationRow,
} from '@announceit/email';
import type { Env } from './env.js';
import { createPostgrestClient } from './postgrest.js';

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

type MembershipSnapshot = Pick<CollaboratorRecord, 'id' | 'role' | 'accepted'>;

export type CollaborationMutation = {
  readonly widgetId: string;
  readonly actorUserId: string;
  readonly ownerId: string;
  readonly userId: string;
} & (
  | { readonly action: 'invite'; readonly role: Role }
  | { readonly action: 'role'; readonly role: Role; readonly previous: MembershipSnapshot }
  | { readonly action: 'accept' | 'remove'; readonly previous: MembershipSnapshot }
  | { readonly action: 'transfer'; readonly confirmed: true }
);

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
  /** Commits the change, audit and email reservations as one transaction. */
  mutate(
    command: CollaborationMutation,
    emails: readonly CreateNotificationInput[],
  ): Promise<NotificationRecord[]>;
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

    async mutate(command, emails) {
      const previous = 'previous' in command ? command.previous : null;
      const res = await postgrest.request(
        'rpc/mutate_widget_collaboration',
        'mutateCollaboration',
        {
          method: 'POST',
          body: JSON.stringify({
            p_widget_id: command.widgetId,
            p_actor_user_id: command.actorUserId,
            p_owner_id: command.ownerId,
            p_user_id: command.userId,
            p_action: command.action,
            p_role: 'role' in command ? command.role : null,
            p_previous: previous
              ? { id: previous.id, role: previous.role, accepted: previous.accepted }
              : null,
            p_confirmed: command.action === 'transfer' && command.confirmed,
            p_emails: emails,
          }),
        },
      );
      const rows = (await res.json()) as NotificationRow[];
      return rows.map((row) => mapNotificationRow(row));
    },
  };
}
