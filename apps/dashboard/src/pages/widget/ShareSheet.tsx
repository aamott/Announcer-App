/**
 * Interim Share sheet (plan:widget-page): the pre-existing SharingTab logic
 * re-homed into the shared `Sheet` primitive, opened from the widget page
 * toolbar or the `?share=1` deep link (the permanent redirect target of the
 * retired `/widgets/:id/sharing` tab URL).
 *
 * This is deliberately a LIFT of the WP-09 surface, not the redesign — the
 * approved Share dialog internals (plain-language roles, pending-invitation
 * resend/revoke) are a separate story (`plan:share-dialog`). What is preserved
 * exactly: owner management (invite, role changes, remove, ownership transfer)
 * and the non-owner explanatory/pending-invite acceptance variant. No resend,
 * cancel-invite, or copy-link capabilities are invented here because the
 * backend does not expose them yet.
 *
 * Client gating is UX only — the API worker re-enforces ownership server-side
 * and writes immutable audit logs; RLS is the final guard.
 */
import { useCallback, useEffect, useState } from 'react';
import type { AssignableCollaboratorRole, MembershipView } from '@announceit/types';
import { Button, EmptyState, Sheet, Spinner, StatusMessage } from '@announceit/ui';
import { useCan } from '../../auth/PermissionGate.js';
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

export interface ShareSheetProps {
  readonly widgetId: string;
  readonly open: boolean;
  readonly onClose: () => void;
}

export function ShareSheet({ widgetId, open, onClose }: ShareSheetProps) {
  const canManage = useCan('collaborator.manage');
  return (
    <Sheet open={open} onClose={onClose} title="Share" closeLabel="Close sharing">
      {canManage ? <OwnerSharing widgetId={widgetId} /> : <NonOwnerSharing widgetId={widgetId} />}
    </Sheet>
  );
}

/** Owner-facing management surface: list + invite + role controls + transfer. */
function OwnerSharing({ widgetId }: { readonly widgetId: string }) {
  const { data, loading, error, apply } = useCollaborators(widgetId);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  /** Runs a mutation, applying the fresh list and showing a success notice. */
  const run = useCallback(async (action: () => Promise<void>): Promise<void> => {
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
  }, []);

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
 * Non-owner variant. Shows an "accept invitation" panel when the user has a
 * pending invite, otherwise a read-only explanation — deep links to sharing
 * never 404 solely because of role.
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
