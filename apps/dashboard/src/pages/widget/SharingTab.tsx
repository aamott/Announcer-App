/**
 * Widget Sharing tab (WP-09): collaborator management + invitations + ownership.
 *
 * Owners get the full management UI (invite, role changes, transfer ownership).
 * Non-owners get a read-only message, plus an "accept invitation" affordance when
 * they have a pending invite (accept-before-active). Client gating is UX only —
 * the API worker re-enforces ownership server-side and writes immutable audit
 * logs; RLS is the final guard.
 */
import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import type { AssignableCollaboratorRole, MembershipView } from '@announceit/types';
import { Button, EmptyState, Spinner, StatusMessage } from '@announceit/ui';
import { PermissionGate } from '../../auth/PermissionGate.js';
import { Sharing } from '../../sharing/Sharing.js';
import {
  acceptInvite,
  changeCollaboratorRole,
  fetchMembership,
  inviteCollaborator,
  removeCollaborator,
  transferOwnership,
  useCollaborators,
} from '../../sharing/sharingApi.js';

function messageOf(e: unknown, fallback: string): string {
  return e instanceof Error ? e.message : fallback;
}

export function SharingTab() {
  const { widgetId = '' } = useParams();
  return (
    <PermissionGate
      capability="collaborator.manage"
      fallback={<NonOwnerSharing widgetId={widgetId} />}
    >
      <OwnerSharing widgetId={widgetId} />
    </PermissionGate>
  );
}

/** Owner-facing management surface: list + invite + role controls + transfer. */
function OwnerSharing({ widgetId }: { readonly widgetId: string }) {
  const { data, loading, error, apply } = useCollaborators(widgetId);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  /** Runs a mutation, applying the fresh list and showing a success notice. */
  const run = useCallback(
    async (action: () => Promise<void>): Promise<void> => {
      setBusy(true);
      setActionError(null);
      setNotice(null);
      try {
        await action();
      } catch (e) {
        setActionError(messageOf(e, 'Something went wrong.'));
      } finally {
        setBusy(false);
      }
    },
    [],
  );

  if (loading) return <Spinner label="Loading collaborators" />;
  if (error) return <StatusMessage tone="error">{error}</StatusMessage>;
  if (!data) return <StatusMessage tone="error">Collaborators not found.</StatusMessage>;

  return (
    <Sharing
      data={data}
      busy={busy}
      error={actionError}
      notice={notice}
      onInvite={(email, role: AssignableCollaboratorRole) =>
        void run(async () => {
          apply(await inviteCollaborator(widgetId, email, role));
          setNotice(`Invitation sent to ${email}.`);
        })
      }
      onChangeRole={(userId, role) =>
        void run(async () => {
          apply(await changeCollaboratorRole(widgetId, userId, role));
          setNotice('Role updated.');
        })
      }
      onRemove={(userId) =>
        void run(async () => {
          apply(await removeCollaborator(widgetId, userId));
          setNotice('Collaborator removed.');
        })
      }
      onTransfer={(userId) =>
        void run(async () => {
          apply(await transferOwnership(widgetId, userId));
          setNotice('Ownership transferred. You are now an editor.');
        })
      }
    />
  );
}

/**
 * Non-owner view. Shows an "accept invitation" panel when the user has a pending
 * invite, otherwise a read-only explanation.
 */
function NonOwnerSharing({ widgetId }: { readonly widgetId: string }) {
  const [membership, setMembership] = useState<MembershipView | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [accepted, setAccepted] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    fetchMembership(widgetId)
      .then(setMembership)
      .catch((e: unknown) => setError(messageOf(e, 'Failed to load your access')))
      .finally(() => setLoading(false));
  }, [widgetId]);

  useEffect(() => {
    load();
  }, [load]);

  async function accept(): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      await acceptInvite(widgetId);
      setAccepted(true);
    } catch (e) {
      setError(messageOf(e, 'Failed to accept the invitation.'));
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <Spinner label="Loading your access" />;
  if (error) return <StatusMessage tone="error">{error}</StatusMessage>;

  if (accepted) {
    return (
      <StatusMessage tone="success">
        Invitation accepted. Refresh to see the widget with your new role.
      </StatusMessage>
    );
  }

  if (membership?.pending) {
    return (
      <EmptyState
        title="You have a pending invitation"
        description="Accept to activate your access to this widget."
        action={
          <Button disabled={busy} onClick={() => void accept()}>
            {busy ? 'Accepting…' : 'Accept invitation'}
          </Button>
        }
      />
    );
  }

  return (
    <EmptyState
      title="Sharing"
      description="Only the owner can manage collaborators for this widget."
    />
  );
}
