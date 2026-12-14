import { useId, useState } from 'react';
import type { ChangeEvent } from 'react';
import type { AssignableCollaboratorRole, WidgetInvitationView } from '@announceit/types';
import { Button, ConfirmDialog, StatusMessage } from '@announceit/ui';
import { ASSIGNABLE_ROLE_PICKER_ORDER, COLLABORATOR_ROLE_COPY } from '../../sharing/roleCopy.js';
import { writeTextToClipboard } from '../../widgets/clipboard.js';

export interface PendingInvitationsSectionProps {
  readonly invitations: readonly WidgetInvitationView[];
  readonly busy: boolean;
  /** Resolves to the current absolute review URL, which this component copies. */
  readonly onCopyLink: (invitationId: string) => Promise<string>;
  readonly onResend: (invitationId: string) => void;
  readonly onRevoke: (invitationId: string) => void;
  readonly onChangeRole: (invitationId: string, role: AssignableCollaboratorRole) => void;
}

function formatDate(isoDate: string): string {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(isoDate));
}

export function PendingInvitationsSection({
  invitations,
  busy,
  onCopyLink,
  onResend,
  onRevoke,
  onChangeRole,
}: PendingInvitationsSectionProps) {
  const headingId = useId();
  const [revokeTarget, setRevokeTarget] = useState<WidgetInvitationView | null>(null);
  const [copyState, setCopyState] = useState<{
    readonly id: string;
    readonly message: string;
  } | null>(null);
  const activeInvitations = invitations.filter(
    (invitation) => invitation.state === 'pending' || invitation.state === 'expired',
  );

  async function copyLink(invitationId: string): Promise<void> {
    setCopyState(null);
    try {
      await writeTextToClipboard(await onCopyLink(invitationId));
      setCopyState({ id: invitationId, message: 'Invitation link copied.' });
    } catch {
      setCopyState({ id: invitationId, message: 'Could not copy the invitation link.' });
    }
  }

  function updateRole(
    invitation: WidgetInvitationView,
    event: ChangeEvent<HTMLSelectElement>,
  ): void {
    const nextRole = ASSIGNABLE_ROLE_PICKER_ORDER.find(
      (role) => role === event.currentTarget.value,
    );
    if (nextRole && nextRole !== invitation.role) onChangeRole(invitation.id, nextRole);
  }

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3">
      <div>
        <h3 id={headingId} className="m-0 text-title font-semibold text-foreground">
          Pending invitations
        </h3>
      </div>

      {activeInvitations.length === 0 ? (
        <p className="m-0 text-body text-muted">No pending invitations.</p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {activeInvitations.map((invitation) => (
            <li
              key={invitation.id}
              className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="m-0 font-medium break-all text-foreground">{invitation.email}</p>
                <span
                  className={
                    invitation.state === 'expired'
                      ? 'text-body text-danger'
                      : 'text-body text-muted'
                  }
                >
                  {invitation.state === 'expired' ? 'Expired' : 'Pending'}
                </span>
              </div>
              <p className="m-0 text-body text-muted">
                Expires{' '}
                <time dateTime={invitation.expiresAt}>{formatDate(invitation.expiresAt)}</time>
              </p>
              <label className="flex flex-col gap-1 text-body text-foreground">
                Role for {invitation.email}
                <select
                  value={invitation.role}
                  disabled={busy}
                  onChange={(event) => updateRole(invitation, event)}
                  className="
                    min-h-11 rounded-md border border-border bg-surface px-3 text-foreground
                  "
                >
                  {ASSIGNABLE_ROLE_PICKER_ORDER.map((role) => (
                    <option key={role} value={role}>
                      {COLLABORATOR_ROLE_COPY[role].label}
                    </option>
                  ))}
                </select>
              </label>
              {copyState && copyState.id === invitation.id ? (
                <StatusMessage
                  tone={copyState.message.startsWith('Could not') ? 'error' : 'success'}
                >
                  {copyState.message}
                </StatusMessage>
              ) : null}
              <div className="flex flex-wrap gap-2">
                {invitation.state === 'pending' ? (
                  <Button
                    variant="secondary"
                    disabled={busy}
                    onClick={() => void copyLink(invitation.id)}
                  >
                    Copy link
                  </Button>
                ) : null}
                <Button variant="secondary" disabled={busy} onClick={() => onResend(invitation.id)}>
                  Resend
                </Button>
                <Button
                  variant="danger"
                  disabled={busy}
                  onClick={() => setRevokeTarget(invitation)}
                >
                  Revoke
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <ConfirmDialog
        open={revokeTarget !== null}
        title="Revoke invitation?"
        description={
          revokeTarget
            ? `${revokeTarget.email} will no longer be able to use this invitation link.`
            : undefined
        }
        confirmLabel="Revoke invitation"
        destructive
        loading={busy}
        onCancel={() => setRevokeTarget(null)}
        onConfirm={() => {
          if (!revokeTarget) return;
          onRevoke(revokeTarget.id);
          setRevokeTarget(null);
        }}
      />
    </section>
  );
}
