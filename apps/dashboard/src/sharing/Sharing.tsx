/**
 * Owner-facing Share dialog contents (plan:share-dialog): one honest people
 * list, the existing-account invite form, role changes, and removal.
 *
 * The component is deliberately limited to the collaboration endpoints that
 * exist today. It does not invent resend, cancel/revoke, copy-link, expiry, or
 * no-account invitation affordances; those belong to the invitation-flow work.
 * Ownership transfer is likewise absent here and lives in Settings → Lifecycle
 * & danger.
 *
 * This component is pure props + callbacks (orchestration lives in
 * `ShareSheet`) so it is trivially testable. It is rendered only behind the
 * `collaborator.manage` gate; client gating is UX, while the API worker and RLS
 * remain the authorization boundary.
 */
import { useState, type FormEvent } from 'react';
import type {
  AssignableCollaboratorRole,
  CollaboratorView,
  CollaboratorsResponse,
} from '@announceit/types';
import {
  Badge,
  Button,
  EmptyState,
  Input,
  Select,
  StatusMessage,
  avatarInitials,
  cn,
} from '@announceit/ui';
import { ConfirmButton } from '../components/ConfirmButton.js';
import {
  ASSIGNABLE_ROLE_PICKER_ORDER,
  COLLABORATOR_ROLE_COPY,
  collaboratorRoleLabel,
} from './roleCopy.js';

export interface SharingProps {
  readonly data: CollaboratorsResponse;
  readonly busy?: boolean;
  readonly error?: string | null;
  readonly notice?: string | null;
  /** Current user id, used only to annotate the owner's row as "(you)". */
  readonly currentUserId?: string | null;
  /** Returns whether the invite succeeded so the email field is cleared only then. */
  readonly onInvite: (email: string, role: AssignableCollaboratorRole) => Promise<boolean>;
  readonly onChangeRole: (userId: string, role: AssignableCollaboratorRole) => void;
  readonly onRemove: (userId: string) => void;
}

/** A collaborator's best display name, falling back to their email. */
function displayName(name: string | null, email: string): string {
  return name ?? email;
}

// User-facing invitation dates use the viewer's local calendar day. UTC analytics
// keys deliberately differ because they are billing/reporting buckets.
const dateFormatter = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});

/** Formats an invited date when the backend provides a parseable timestamp. */
function invitedDate(iso: string): string | null {
  if (!iso) return null;
  const time = Date.parse(iso);
  if (Number.isNaN(time)) return null;
  return dateFormatter.format(new Date(time));
}

/** Honest plan-seat sentence; pending rows are included in the server count. */
function seatLine(data: CollaboratorsResponse): string {
  if (data.collaboratorLimit === null) {
    return 'Unlimited collaborator seats on your plan.';
  }
  return `${data.collaboratorCount} of ${data.collaboratorLimit} collaborator seats used · pending invitations count.`;
}

const AVATAR_TONES = [
  'bg-success-subtle text-success',
  'bg-info-subtle text-info',
  'bg-warning-subtle text-warning',
  'bg-primary-subtle text-primary',
] as const;

/** Compact decorative initials avatar for a people row. */
function PersonAvatar({
  name,
  pending = false,
  toneIndex = 0,
}: {
  readonly name: string;
  readonly pending?: boolean;
  readonly toneIndex?: number;
}) {
  const tone = AVATAR_TONES[toneIndex % AVATAR_TONES.length] ?? AVATAR_TONES[0];
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex size-8 shrink-0 items-center justify-center rounded-full text-micro font-semibold',
        pending ? 'border border-dashed border-muted bg-surface text-muted' : tone,
      )}
    >
      {avatarInitials(name)}
    </span>
  );
}

/** Builds the required access/status/date metadata line for a non-owner row. */
function accessSummary(person: CollaboratorView): string {
  const parts = [
    collaboratorRoleLabel(person.role),
    person.accepted ? 'Accepted' : 'Pending invitation',
  ];
  const invited = invitedDate(person.invitedAt);
  if (invited) parts.push(`Invited ${invited}`);
  return parts.join(' · ');
}

/** Shared row geometry: wrapping keeps every control thumb-reachable on phones. */
const rowClasses = 'flex flex-wrap items-center gap-x-3 gap-y-2 py-3';

export function Sharing({
  data,
  busy = false,
  error,
  notice,
  currentUserId = null,
  onInvite,
  onChangeRole,
  onRemove,
}: SharingProps) {
  const [email, setEmail] = useState('');
  // Least-privilege default per the approved sharing model — never viewer or editor.
  const [role, setRole] = useState<AssignableCollaboratorRole>('announcement_manager');

  const ownerRow = data.collaborators.find((person) => person.isOwner);
  const collaborators = data.collaborators.filter((person) => !person.isOwner);
  const trimmedEmail = email.trim();
  const selectedRoleCopy = COLLABORATOR_ROLE_COPY[role];

  /** Sends through the owner-only worker endpoint; failed server results keep the email intact. */
  function submitInvite(event: FormEvent): void {
    event.preventDefault();
    if (!trimmedEmail || !data.canInvite || busy) return;
    void onInvite(trimmedEmail, role).then((sent) => {
      if (sent) setEmail('');
    });
  }

  return (
    <div className="flex flex-col gap-5">
      {notice ? <StatusMessage tone="success">{notice}</StatusMessage> : null}
      {error ? <StatusMessage tone="error">{error}</StatusMessage> : null}

      <section aria-label="Invite a person" className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <h3 className="m-0 text-caption font-semibold text-foreground">Invite a person</h3>
          <p className="m-0 text-micro text-muted">{seatLine(data)}</p>
        </div>
        <form className="flex flex-col gap-2 sm:flex-row" onSubmit={submitInvite}>
          <label className="min-w-0 flex-1">
            <span className="sr-only">Email address</span>
            <Input
              type="email"
              autoComplete="off"
              placeholder="teammate@example.com"
              value={email}
              disabled={busy || !data.canInvite}
              required
              className="h-10 w-full sm:h-9"
              onChange={(event) => setEmail(event.target.value)}
            />
          </label>
          <label className="min-w-0 sm:w-52">
            <span className="sr-only">Role</span>
            <Select
              value={role}
              disabled={busy || !data.canInvite}
              aria-describedby="invite-role-description"
              className="h-10 w-full sm:h-9"
              onChange={(event) => setRole(event.target.value as AssignableCollaboratorRole)}
            >
              {ASSIGNABLE_ROLE_PICKER_ORDER.map((assignableRole) => (
                <option key={assignableRole} value={assignableRole}>
                  {collaboratorRoleLabel(assignableRole)}
                </option>
              ))}
            </Select>
          </label>
          <Button
            type="submit"
            disabled={busy || !data.canInvite || trimmedEmail.length === 0}
            className="h-10 sm:h-9"
          >
            {busy ? 'Inviting…' : 'Invite'}
          </Button>
        </form>
        <p id="invite-role-description" className="m-0 text-micro text-muted">
          <span className="font-semibold text-foreground">{selectedRoleCopy.label}.</span>{' '}
          {selectedRoleCopy.description}
        </p>
        <p className="m-0 text-micro text-muted">
          They must already have an AnnounceIt account. If none is found, the server error appears
          here. They receive an email asking them to accept.
        </p>
        {!data.canInvite ? (
          <StatusMessage tone="warning">
            You have reached your plan&rsquo;s collaborator limit. Upgrade your plan to invite more
            people.
          </StatusMessage>
        ) : null}
      </section>

      <section aria-label="People with access" className="flex flex-col gap-2">
        <h3 className="m-0 text-caption font-semibold text-foreground">People with access</h3>
        <ul className="m-0 list-none divide-y divide-border p-0">
          {ownerRow ? (
            <li className={rowClasses}>
              <PersonAvatar name={displayName(ownerRow.displayName, ownerRow.email)} />
              <div className="min-w-0 flex-1 basis-40">
                <p className="m-0 truncate text-caption font-semibold text-foreground">
                  {displayName(ownerRow.displayName, ownerRow.email)}
                  {ownerRow.userId === currentUserId ? ' (you)' : ''}
                </p>
                <p className="m-0 truncate text-micro text-muted">{ownerRow.email}</p>
              </div>
              <Badge tone="primary">{collaboratorRoleLabel('owner')}</Badge>
            </li>
          ) : null}

          {collaborators.map((person, index) => {
            const name = displayName(person.displayName, person.email);
            const pending = !person.accepted;
            const removeQuestion = pending
              ? `Remove this pending invitation for ${name}? They will no longer be able to accept it.`
              : `Remove ${name} from this widget? Their access ends immediately. Announcements they created remain.`;
            return (
              <li key={person.userId} className={rowClasses}>
                <PersonAvatar name={name} pending={pending} toneIndex={index} />
                <div className="min-w-0 flex-1 basis-40">
                  <p className="m-0 truncate text-caption font-semibold text-foreground">{name}</p>
                  <p className="m-0 truncate text-micro text-muted">{person.email}</p>
                  <p className="m-0 mt-1 text-micro text-muted">{accessSummary(person)}</p>
                </div>

                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  {pending ? <Badge tone="warning">Pending</Badge> : null}
                  <label className="sr-only" htmlFor={`role-${person.userId}`}>
                    Role for {name}
                  </label>
                  <span id={`role-description-${person.userId}`} className="sr-only">
                    {COLLABORATOR_ROLE_COPY[person.role].description}
                  </span>
                  <Select
                    id={`role-${person.userId}`}
                    className="h-10 max-w-full sm:h-9 sm:w-auto"
                    value={person.role}
                    disabled={busy}
                    title={COLLABORATOR_ROLE_COPY[person.role].description}
                    aria-describedby={`role-description-${person.userId}`}
                    onChange={(event) =>
                      onChangeRole(person.userId, event.target.value as AssignableCollaboratorRole)
                    }
                  >
                    {ASSIGNABLE_ROLE_PICKER_ORDER.map((assignableRole) => (
                      <option key={assignableRole} value={assignableRole}>
                        {collaboratorRoleLabel(assignableRole)}
                      </option>
                    ))}
                  </Select>
                  <ConfirmButton
                    label="Remove"
                    question={removeQuestion}
                    confirmLabel="Remove"
                    disabled={busy}
                    onConfirm={() => onRemove(person.userId)}
                  />
                </div>
              </li>
            );
          })}
        </ul>

        {collaborators.length === 0 ? (
          <EmptyState
            title="No collaborators yet"
            description="Invite someone above. They appear here until they accept, then become an active member."
          />
        ) : null}
      </section>
    </div>
  );
}
