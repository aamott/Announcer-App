import type { CreateNotificationInput, NotificationRow } from '@announceit/email';
import { mapNotificationRow } from '@announceit/email';
import type {
  AssignableCollaboratorRole,
  InvitationState,
  WidgetInvitationView,
} from '@announceit/types';
import type { Env } from './env.js';
import { createPostgrestClient } from './postgrest.js';

const publicColumns = 'id,email,role,status,invited_at,expires_at';
const reviewColumns = `${publicColumns},token,inviter_email,inviter_display_name,accepted_by,widgets!inner(id,name,owner_id)`;

interface InvitationRow {
  readonly id: string;
  readonly email: string;
  readonly role: AssignableCollaboratorRole;
  readonly status: Exclude<InvitationState, 'expired'>;
  readonly invited_at: string;
  readonly expires_at: string;
}

export interface InvitationRecord extends InvitationRow {
  readonly token: string;
  readonly inviter_email: string;
  readonly inviter_display_name: string | null;
  readonly accepted_by: string | null;
  readonly widgets: { readonly id: string; readonly name: string; readonly owner_id: string };
}

function invitationView(row: InvitationRow): WidgetInvitationView {
  return {
    id: row.id,
    email: row.email,
    role: row.role,
    state:
      row.status === 'pending' && Date.parse(row.expires_at) <= Date.now() ? 'expired' : row.status,
    invitedAt: row.invited_at,
    expiresAt: row.expires_at,
  };
}

export function createInvitationStore(env: Env) {
  const client = createPostgrestClient(env);

  async function find(filter: string) {
    const [row] = await client.getRows<InvitationRecord>(
      `widget_invitations?${filter}&select=${reviewColumns}&widgets.deleted_at=is.null&limit=1`,
      'findWidgetInvitation',
    );
    return row ?? null;
  }

  async function mutate(
    operation: string,
    command: Record<string, unknown>,
    notice: CreateNotificationInput | null,
  ) {
    const result = await client.request(`rpc/${operation}`, operation, {
      method: 'POST',
      body: JSON.stringify({ ...command, p_notice: notice }),
    });
    const rows = (await result.json()) as NotificationRow[];
    return rows.map((row) => mapNotificationRow(row));
  }

  return {
    findByToken: (token: string) => find(`token=eq.${encodeURIComponent(token)}`),
    findByEmail: (widgetId: string, email: string) =>
      find(`widget_id=eq.${encodeURIComponent(widgetId)}&email=eq.${encodeURIComponent(email)}`),
    findForWidget: (widgetId: string, id: string) =>
      find(`widget_id=eq.${encodeURIComponent(widgetId)}&id=eq.${encodeURIComponent(id)}`),

    async list(widgetId: string): Promise<WidgetInvitationView[]> {
      const rows = await client.getRows<InvitationRow>(
        `widget_invitations?widget_id=eq.${encodeURIComponent(widgetId)}&status=eq.pending&select=${publicColumns}&order=invited_at.asc`,
        'listWidgetInvitations',
      );
      return rows.map(invitationView);
    },

    create: (
      command: {
        readonly p_widget_id: string;
        readonly p_owner_id: string;
        readonly p_email: string;
        readonly p_role: AssignableCollaboratorRole;
        readonly p_token: string;
      },
      notice: CreateNotificationInput,
    ) => mutate('create_widget_invitation', command, notice),

    manage: (
      command: {
        readonly p_widget_id: string;
        readonly p_invitation_id: string;
        readonly p_owner_id: string;
        readonly p_token: string;
        readonly p_action: 'role' | 'revoke' | 'resend';
        readonly p_role: AssignableCollaboratorRole;
        readonly p_next_token: string;
      },
      notice: CreateNotificationInput | null,
    ) => mutate('manage_widget_invitation', command, notice),

    respond: (
      command: {
        readonly p_invitation_id: string;
        readonly p_token: string | null;
        readonly p_user_id: string | null;
        readonly p_accept: boolean;
        readonly p_owner_id: string;
        readonly p_role: AssignableCollaboratorRole;
      },
      notice: CreateNotificationInput,
    ) => mutate('respond_to_widget_invitation', command, notice),
  };
}

export { invitationView };
