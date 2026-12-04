/**
 * Presentational Sharing panel (WP-09): collaborator list, invite form, role
 * controls, and the transfer-ownership action.
 *
 * This component is owner-facing — it is only rendered behind the
 * `collaborator.manage` gate in `SharingTab`. It is pure props + callbacks
 * (orchestration lives in `SharingTab`) so it is trivially testable. Role gating
 * here is UX; the API worker re-enforces ownership server-side, and RLS is the
 * final guard.
 *
 * No inline CSS; mobile-first layout via CSS modules.
 */
import { useState } from 'react';
import type { AssignableCollaboratorRole, CollaboratorsResponse, Role } from '@announceit/types';
import { ASSIGNABLE_COLLABORATOR_ROLES } from '@announceit/types';
import { Button, EmptyState, StatusMessage } from '@announceit/ui';
import { ConfirmButton } from '../components/ConfirmButton.js';
import styles from './Sharing.module.css';

export interface SharingProps {
  readonly data: CollaboratorsResponse;
  readonly busy?: boolean;
  readonly error?: string | null;
  readonly notice?: string | null;
  readonly onInvite: (email: string, role: AssignableCollaboratorRole) => void;
  readonly onChangeRole: (userId: string, role: AssignableCollaboratorRole) => void;
  readonly onRemove: (userId: string) => void;
  readonly onTransfer: (userId: string) => void;
}

/** Human-readable label for a role, used across the Sharing UI. */
function roleLabel(role: Role): string {
  switch (role) {
    case 'owner':
      return 'Owner';
    case 'editor':
      return 'Editor';
    case 'announcement_manager':
      return 'Announcement Manager';
    case 'viewer':
      return 'Viewer';
  }
}

/** A collaborator's best display name, falling back to their email. */
function displayName(name: string | null, email: string): string {
  return name ?? email;
}

export function Sharing({
  data,
  busy = false,
  error,
  notice,
  onInvite,
  onChangeRole,
  onRemove,
  onTransfer,
}: SharingProps) {
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<AssignableCollaboratorRole>('viewer');

  const collaborators = data.collaborators.filter((c) => !c.isOwner);
  const ownerRow = data.collaborators.find((c) => c.isOwner);
  const trimmedEmail = email.trim();

  const limitText =
    data.collaboratorLimit === null
      ? 'Unlimited collaborators on your plan.'
      : `${data.collaboratorCount} of ${data.collaboratorLimit} collaborators used.`;

  /** Submits the invite form, then clears the email field on success path. */
  function submitInvite(event: React.FormEvent): void {
    event.preventDefault();
    if (!trimmedEmail || !data.canInvite || busy) return;
    onInvite(trimmedEmail, role);
    setEmail('');
  }

  return (
    <div className={styles.grid}>
      {notice ? <StatusMessage tone="success">{notice}</StatusMessage> : null}
      {error ? <StatusMessage tone="error">{error}</StatusMessage> : null}

      <section className={styles.card} aria-label="Invite a collaborator">
        <h2 className={styles.cardTitle}>Invite a collaborator</h2>
        <p className={styles.muted}>{limitText}</p>
        <form className={styles.inviteForm} onSubmit={submitInvite}>
          <div className={styles.field}>
            <label htmlFor="invite-email">Email address</label>
            <input
              id="invite-email"
              type="email"
              autoComplete="off"
              placeholder="teammate@example.com"
              value={email}
              disabled={busy || !data.canInvite}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div className={styles.field}>
            <label htmlFor="invite-role">Role</label>
            <select
              id="invite-role"
              value={role}
              disabled={busy || !data.canInvite}
              onChange={(e) => setRole(e.target.value as AssignableCollaboratorRole)}
            >
              {ASSIGNABLE_COLLABORATOR_ROLES.map((r) => (
                <option key={r} value={r}>
                  {roleLabel(r)}
                </option>
              ))}
            </select>
          </div>
          <Button type="submit" disabled={busy || !data.canInvite || trimmedEmail.length === 0}>
            {busy ? 'Sending…' : 'Send invite'}
          </Button>
        </form>
        {!data.canInvite ? (
          <StatusMessage tone="warning">
            You have reached your plan&rsquo;s collaborator limit. Upgrade your plan to invite more
            people.
          </StatusMessage>
        ) : null}
      </section>

      <section className={styles.card} aria-label="Collaborators">
        <h2 className={styles.cardTitle}>People with access</h2>

        {ownerRow ? (
          <div className={styles.row}>
            <div className={styles.person}>
              <span className={styles.name}>
                {displayName(ownerRow.displayName, ownerRow.email)}
              </span>
              <span className={styles.email}>{ownerRow.email}</span>
            </div>
            <span className={styles.badge}>Owner</span>
          </div>
        ) : null}

        {collaborators.length === 0 ? (
          <EmptyState
            title="No collaborators yet"
            description="Invite teammates above and assign roles. Invitations are active once accepted."
          />
        ) : (
          <ul className={styles.list}>
            {collaborators.map((c) => (
              <li key={c.userId} className={styles.row}>
                <div className={styles.person}>
                  <span className={styles.name}>{displayName(c.displayName, c.email)}</span>
                  <span className={styles.email}>{c.email}</span>
                  {!c.accepted ? <span className={styles.pending}>Pending invite</span> : null}
                </div>

                <div className={styles.controls}>
                  <label className={styles.srOnly} htmlFor={`role-${c.userId}`}>
                    Role for {displayName(c.displayName, c.email)}
                  </label>
                  <select
                    id={`role-${c.userId}`}
                    value={c.role}
                    disabled={busy}
                    onChange={(e) =>
                      onChangeRole(c.userId, e.target.value as AssignableCollaboratorRole)
                    }
                  >
                    {ASSIGNABLE_COLLABORATOR_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {roleLabel(r)}
                      </option>
                    ))}
                  </select>

                  <ConfirmButton
                    label="Make owner"
                    variant="secondary"
                    question={`Transfer ownership to ${displayName(c.displayName, c.email)}? You will become an editor and lose owner permissions. This cannot be undone.`}
                    confirmLabel="Transfer ownership"
                    disabled={busy}
                    onConfirm={() => onTransfer(c.userId)}
                  />

                  <ConfirmButton
                    label="Remove"
                    question={`Remove ${displayName(c.displayName, c.email)} from this widget?`}
                    confirmLabel="Remove"
                    disabled={busy}
                    onConfirm={() => onRemove(c.userId)}
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
