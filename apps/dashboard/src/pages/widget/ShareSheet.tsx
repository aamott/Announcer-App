/**
 * Share dialog (plan:share-dialog): the owner-facing people-management surface
 * opened from the widget toolbar or the `?share=1` deep link (the permanent
 * redirect target of the retired `/widgets/:id/sharing` tab URL).
 *
 * Accepted members and pending email invitations share this surface. Ownership
 * transfer lives in Settings.
 *
 * Client gating is UX only — the API worker re-enforces ownership server-side
 * and writes immutable audit logs; RLS is the final guard.
 */
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { MembershipView } from '@announceit/types';
import { can } from '@announceit/permissions';
import { Button, EmptyState, Sheet, Spinner, StatusMessage } from '@announceit/ui';
import { useSession } from '../../auth/SessionContext.js';
import { useWidgetRole } from '../../auth/WidgetRoleContext.js';
import { Sharing } from '../../sharing/Sharing.js';
import { COLLABORATOR_ROLE_COPY } from '../../sharing/roleCopy.js';
import {
  acceptInvite,
  changeCollaboratorRole,
  fetchMembership,
  fetchInvitationLink,
  manageInvitation,
  inviteCollaborator,
  removeCollaborator,
  useCollaborators,
} from '../../sharing/sharingApi.js';
import { PendingInvitationsSection } from './PendingInvitationsSection.js';

function messageOf(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

export interface ShareSheetProps {
  readonly widgetId: string;
  readonly widgetName: string;
  readonly open: boolean;
  readonly onClose: () => void;
  /** Called after the invitee's accept succeeds so the host can refresh access-gated data. */
  readonly onAccepted?: () => void;
}

export function ShareSheet({ widgetId, widgetName, open, onClose, onAccepted }: ShareSheetProps) {
  const roleState = useWidgetRole();
  const role = roleState?.status === 'ready' ? roleState.role : null;
  const roleLoading = roleState?.status === 'loading';
  const canManage = role !== null && can(role, 'collaborator.manage');
  const [invitationAccepted, setInvitationAccepted] = useState(false);

  // Acceptance invalidates the account role cache, which briefly puts the role
  // provider back into its loading state. Keep the success fact one level above
  // NonOwnerSharing so that fail-closed role reload cannot unmount it and erase
  // the just-completed acceptance before the user has read it.
  useEffect(() => setInvitationAccepted(false), [widgetId]);
  const handleInvitationAccepted = useCallback(() => {
    setInvitationAccepted(true);
    onAccepted?.();
  }, [onAccepted]);

  let sharingBody: ReactNode;
  if (roleLoading) {
    sharingBody = <Spinner label="Loading sharing permissions" />;
  } else if (canManage) {
    sharingBody = <OwnerSharing widgetId={widgetId} />;
  } else {
    sharingBody = (
      <NonOwnerSharing
        widgetId={widgetId}
        accepted={invitationAccepted}
        onAccepted={handleInvitationAccepted}
      />
    );
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={`Share ${widgetName}`}
      description="People can work only on this widget — not your other widgets or billing."
      closeLabel="Close sharing"
      className="md:max-w-xl"
      footer={canManage ? <TransferHomeNote widgetId={widgetId} /> : null}
    >
      {sharingBody}
    </Sheet>
  );
}

/** Owner-only signpost; the dangerous transfer flow itself is never in this dialog. */
function TransferHomeNote({ widgetId }: { readonly widgetId: string }) {
  return (
    <p className="m-0">
      Transfer ownership lives in{' '}
      <Link
        to={`/widgets/${widgetId}/settings`}
        className="font-semibold text-primary underline decoration-primary/40 underline-offset-2"
      >
        Settings → Lifecycle & danger
      </Link>
      .
    </p>
  );
}

/** Owner-facing management surface: list + invite + role controls + remove. */
function OwnerSharing({ widgetId }: { readonly widgetId: string }) {
  const { user } = useSession();
  const { data, loading, error, apply } = useCollaborators(widgetId);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  /**
   * Runs a mutation, applying the fresh list and showing the server outcome.
   * Returns success so the form can preserve the typed email after a server rejection.
   */
  const run = useCallback(async (action: () => Promise<void>): Promise<boolean> => {
    setBusy(true);
    setActionError(null);
    setNotice(null);
    try {
      await action();
      return true;
    } catch (error: unknown) {
      setActionError(messageOf(error, 'Something went wrong.'));
      return false;
    } finally {
      setBusy(false);
    }
  }, []);

  if (loading) return <Spinner label="Loading collaborators" />;
  if (error) return <StatusMessage tone="error">{error}</StatusMessage>;
  if (!data) return <StatusMessage tone="error">Collaborators not found.</StatusMessage>;

  return (
    <>
      <Sharing
        data={data}
        busy={busy}
        error={actionError}
        notice={notice}
        currentUserId={user?.id ?? null}
        onInvite={(email, role) =>
          run(async () => {
            apply(await inviteCollaborator(widgetId, email, role));
            setNotice(`Invitation created for ${email}.`);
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
            setNotice('Person removed.');
          })
        }
      />
      {data.invitations ? (
        <PendingInvitationsSection
          invitations={data.invitations}
          busy={busy}
          onCopyLink={(id) => fetchInvitationLink(widgetId, id)}
          onResend={(id) =>
            void run(async () => {
              apply(await manageInvitation(widgetId, id, 'resend'));
              setNotice('Invitation sent again.');
            })
          }
          onRevoke={(id) =>
            void run(async () => {
              apply(await manageInvitation(widgetId, id, 'revoke'));
              setNotice('Invitation revoked.');
            })
          }
          onChangeRole={(id, role) =>
            void run(async () => {
              apply(await manageInvitation(widgetId, id, 'role', role));
              setNotice('Invitation role updated.');
            })
          }
        />
      ) : null}
    </>
  );
}

/**
 * Non-owner variant. Shows an "accept invitation" panel when the user has a
 * pending invite, otherwise a read-only explanation — deep links to sharing
 * never 404 solely because of role, and owner controls never render here.
 */
function NonOwnerSharing({
  widgetId,
  accepted,
  onAccepted,
}: {
  readonly widgetId: string;
  readonly accepted: boolean;
  readonly onAccepted?: () => void;
}) {
  const [membership, setMembership] = useState<MembershipView | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let current = true;
    setLoading(true);
    setError(null);
    fetchMembership(widgetId)
      .then((nextMembership) => {
        if (current) setMembership(nextMembership);
      })
      .catch((membershipError: unknown) => {
        if (current) setError(messageOf(membershipError, 'Failed to load your access'));
      })
      .finally(() => {
        if (current) setLoading(false);
      });
    return () => {
      current = false;
    };
  }, [widgetId]);

  async function accept(): Promise<void> {
    setBusy(true);
    setError(null);
    let didAccept = false;
    try {
      await acceptInvite(widgetId);
      didAccept = true;
    } catch (acceptError: unknown) {
      setError(messageOf(acceptError, 'Failed to accept the invitation.'));
    } finally {
      setBusy(false);
    }
    // The parent uses this to retry the widget row, which was correctly
    // invisible before acceptance. Keep it outside the mutation try/catch so a
    // host-side refresh problem can never misreport the successful accept as a
    // failed invitation mutation.
    if (didAccept) onAccepted?.();
  }

  // A completed accept remains truthful even while the remounted panel refetches
  // its now-active membership; showing the success first avoids a needless
  // spinner flash caused by the fail-closed role reload boundary above.
  if (accepted) {
    return (
      <StatusMessage tone="success">Invitation accepted. Your access is active.</StatusMessage>
    );
  }

  if (loading) return <Spinner label="Loading your access" />;
  if (error) return <StatusMessage tone="error">{error}</StatusMessage>;

  if (membership?.pending) {
    const roleCopy = membership.role ? COLLABORATOR_ROLE_COPY[membership.role] : null;
    return (
      <EmptyState
        title="You have a pending invitation"
        description={
          roleCopy
            ? `${roleCopy.label}: ${roleCopy.description} Accept to activate your access to this widget.`
            : 'Accept to activate your access to this widget.'
        }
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
      title="Sharing is owner-managed"
      description="Only the widget owner can invite people, change roles, or remove access for this widget."
    />
  );
}
