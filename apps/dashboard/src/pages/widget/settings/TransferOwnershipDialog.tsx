/**
 * Transfer ownership dialog (plan:widget-settings-page): the dedicated,
 * confirmed ownership-transfer flow — deliberately NOT a role dropdown in the
 * people list. The target must be an already-active (accepted) member;
 * pending invitations cannot receive ownership. On transfer the former owner
 * becomes "Can edit widget" (editor), and future usage billing moves to the
 * new owner's account.
 *
 * This component owns its own orchestration (loading members + the transfer
 * mutation) because both go through the same owner-only collaborators API;
 * the parent only needs the `onTransferred` notification to refresh its
 * role-dependent rendering. Server-side the API worker re-enforces ownership
 * and writes the immutable audit log.
 */
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import type { CollaboratorView } from '@announceit/types';
import { ConfirmDialog, Select, Spinner, StatusMessage } from '@announceit/ui';
import { fetchCollaborators, transferOwnership } from '../../../sharing/sharingApi.js';

export interface TransferOwnershipDialogProps {
  readonly widgetId: string;
  readonly open: boolean;
  readonly onClose: () => void;
  /** Called once the transfer succeeds — the current user is now an editor. */
  readonly onTransferred: () => void;
}

/** A member's best display name, mirroring the Sharing panel's fallback. */
function memberLabel(member: CollaboratorView): string {
  return member.displayName ? `${member.displayName} (${member.email})` : member.email;
}

export function TransferOwnershipDialog({
  widgetId,
  open,
  onClose,
  onTransferred,
}: TransferOwnershipDialogProps) {
  const [members, setMembers] = useState<readonly CollaboratorView[] | null>(null);
  const [usesRequests, setUsesRequests] = useState(false);
  const [requested, setRequested] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedUserId, setSelectedUserId] = useState('');
  const [transferring, setTransferring] = useState(false);
  const [transferError, setTransferError] = useState<string | null>(null);

  // Load the member list fresh each time the dialog opens; reset selection.
  const load = useCallback(() => {
    setMembers(null);
    setLoadError(null);
    setTransferError(null);
    setSelectedUserId('');
    setRequested(false);
    fetchCollaborators(widgetId)
      .then((data) => {
        // Only ACTIVE members are eligible targets — a pending invitation
        // cannot receive ownership because the invitee has no access yet.
        setUsesRequests(data.invitations !== undefined);
        setMembers(data.collaborators.filter((c) => !c.isOwner && c.accepted));
      })
      .catch((e: unknown) =>
        setLoadError(e instanceof Error ? e.message : 'Failed to load members.'),
      );
  }, [widgetId]);

  useEffect(() => {
    if (open) load();
  }, [open, load]);

  async function confirmTransfer(): Promise<void> {
    if (!selectedUserId || transferring) return;
    setTransferring(true);
    setTransferError(null);
    try {
      const result = await transferOwnership(widgetId, selectedUserId);
      if ('state' in result) {
        setRequested(true);
        setTransferring(false);
      } else {
        onTransferred();
      }
    } catch (e) {
      setTransferError(e instanceof Error ? e.message : 'Failed to transfer ownership.');
      setTransferring(false);
    }
  }

  let membersArea: ReactNode;
  if (members === null && !loadError) {
    membersArea = <Spinner label="Loading members" />;
  } else if (loadError) {
    membersArea = <StatusMessage tone="error">{loadError}</StatusMessage>;
  } else if (members !== null && members.length === 0) {
    membersArea = (
      <span className="block text-caption text-muted">
        There is no active member to transfer to yet. Invite someone in Share first — once they
        accept, they appear here.
      </span>
    );
  } else {
    membersArea = (
      <label className="flex flex-col gap-1.5 text-caption font-semibold text-foreground">
        New owner
        <Select
          value={selectedUserId}
          disabled={transferring}
          onChange={(e) => setSelectedUserId(e.target.value)}
        >
          <option value="">Choose a member…</option>
          {(members ?? []).map((member) => (
            <option key={member.userId} value={member.userId}>
              {memberLabel(member)}
            </option>
          ))}
        </Select>
      </label>
    );
  }

  const description = (
    <span className="flex flex-col gap-3">
      <span className="block">
        The new owner gains full control of this widget, including settings, people, and lifecycle.
        You become &ldquo;Can edit widget&rdquo;. Future usage billing for this widget moves to the
        new owner&apos;s account, and their plan and spending controls apply immediately. This
        cannot be undone by you — only the new owner can transfer it back.
      </span>
      {requested ? (
        <span className="block text-caption text-muted">
          Request sent. The recipient must accept before ownership changes.
        </span>
      ) : (
        membersArea
      )}
      {transferError ? <StatusMessage tone="error">{transferError}</StatusMessage> : null}
    </span>
  );

  return (
    <ConfirmDialog
      open={open}
      title="Transfer ownership"
      description={description}
      confirmLabel={usesRequests ? 'Request ownership transfer' : 'Transfer ownership'}
      loading={transferring}
      disabled={selectedUserId.length === 0 || requested}
      onConfirm={() => void confirmTransfer()}
      onCancel={onClose}
    />
  );
}
