import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { OwnershipTransferView, RespondToOwnershipRequest } from '@announceit/types';
import { Button, ConfirmDialog, Skeleton, StatusMessage } from '@announceit/ui';
import { ApiError, api } from '../api/client.js';
import { Page } from '../components/Page.js';
import { invalidateWidgetRoles } from '../auth/widgetMembershipApi.js';

interface OwnershipResponse {
  readonly widgetId: string;
}

const STATE_COPY: Record<Exclude<OwnershipTransferView['state'], 'pending'>, string> = {
  accepted: 'This ownership transfer has been accepted.',
  declined: 'This ownership transfer was declined.',
  canceled: 'This ownership transfer request was canceled.',
  expired: 'This ownership transfer request expired.',
};

export function OwnershipReviewPage() {
  const { widgetId = '' } = useParams();
  const navigate = useNavigate();
  const [request, setRequest] = useState<OwnershipTransferView | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [confirmAction, setConfirmAction] = useState<'decline' | 'cancel' | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [reloadVersion, setReloadVersion] = useState(0);

  useEffect(() => {
    let current = true;
    setLoading(true);
    setLoadError(null);
    setUnavailable(false);
    setConfirmed(false);
    setRequest(null);
    void api
      .get<OwnershipTransferView | null>(`/widgets/${encodeURIComponent(widgetId)}/ownership`)
      .then((result) => {
        if (current) setRequest(result);
      })
      .catch((cause: unknown) => {
        if (!current) return;
        if (cause instanceof ApiError && cause.status === 404) {
          setUnavailable(true);
        } else {
          setLoadError('We could not load this ownership request. Try again in a moment.');
        }
      })
      .finally(() => {
        if (current) setLoading(false);
      });
    return () => {
      current = false;
    };
  }, [widgetId, reloadVersion]);

  async function respond(action: RespondToOwnershipRequest['action']): Promise<void> {
    if (!request) return;
    setBusy(true);
    setActionError(null);
    const body: RespondToOwnershipRequest = {
      transferId: request.id,
      action,
      ...(action === 'accept' ? { confirmed: true } : {}),
    };
    try {
      const result = await api.post<OwnershipResponse>(
        `/widgets/${encodeURIComponent(widgetId)}/ownership/respond`,
        body,
      );
      if (action === 'accept') {
        invalidateWidgetRoles();
        void navigate(`/widgets/${encodeURIComponent(result.widgetId)}`, { replace: true });
      } else {
        setRequest((current) =>
          current ? { ...current, state: action === 'decline' ? 'declined' : 'canceled' } : current,
        );
      }
      setConfirmAction(null);
    } catch (cause: unknown) {
      setActionError(
        cause instanceof Error ? cause.message : 'We could not update this ownership request.',
      );
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <Page title="Review ownership transfer">
        <Skeleton className="h-28" />
      </Page>
    );
  }

  if (unavailable) {
    return (
      <Page title="Ownership request unavailable">
        <p className="m-0 text-body text-muted">
          This ownership request is unavailable. It may have expired or already been handled.
        </p>
      </Page>
    );
  }

  if (!request && !loadError) {
    return (
      <Page title="Ownership request unavailable">
        <p className="m-0 text-body text-muted">
          This ownership request is unavailable. It may have expired or already been handled.
        </p>
      </Page>
    );
  }

  if (loadError || !request) {
    return (
      <Page title="Review ownership transfer">
        <StatusMessage tone="error">
          {loadError ?? 'This ownership request is no longer available.'}
        </StatusMessage>
        {loadError ? (
          <Button
            variant="secondary"
            className="self-start"
            onClick={() => setReloadVersion((version) => version + 1)}
          >
            Try again
          </Button>
        ) : null}
      </Page>
    );
  }

  if (request.state !== 'pending') {
    return (
      <Page title="Ownership transfer">
        <p className="m-0 text-body text-foreground">
          <strong>{request.widgetName}</strong>
        </p>
        <StatusMessage tone={request.state === 'accepted' ? 'success' : 'info'}>
          {STATE_COPY[request.state]}
        </StatusMessage>
        {request.state === 'accepted' && request.viewer === 'recipient' ? (
          <Link
            className="text-caption font-semibold text-primary underline"
            to={`/widgets/${encodeURIComponent(request.widgetId)}`}
          >
            Open {request.widgetName}
          </Link>
        ) : null}
      </Page>
    );
  }

  const recipient = request.viewer === 'recipient';
  const confirmTitle =
    confirmAction === 'decline' ? 'Decline ownership transfer?' : 'Cancel transfer request?';

  return (
    <Page
      title="Review ownership transfer"
      subtitle={
        recipient
          ? 'A collaborator wants to transfer this widget to you.'
          : 'Waiting for the recipient to respond.'
      }
    >
      {actionError ? <StatusMessage tone="error">{actionError}</StatusMessage> : null}
      <section
        className="rounded-card border border-border bg-surface p-4 shadow-card md:p-5"
        aria-label="Transfer details"
      >
        <h2 className="m-0 text-title font-semibold text-foreground">{request.widgetName}</h2>
        <p className="m-0 mt-2 text-body text-muted">
          {recipient
            ? 'If you accept, you become the widget owner. Future view usage and any related billing responsibility move to your account and plan.'
            : 'The invited collaborator has not responded. If accepted, they become the widget owner and future view usage and related billing responsibility move to their account and plan.'}
        </p>
        <p className="m-0 mt-3 text-caption text-muted">
          Expires{' '}
          <time dateTime={request.expiresAt}>
            {new Date(request.expiresAt).toLocaleDateString()}
          </time>
        </p>
      </section>

      {recipient ? (
        <div className="flex flex-col gap-3">
          <label className="flex items-start gap-3 text-body text-foreground">
            <input
              type="checkbox"
              required
              checked={confirmed}
              disabled={busy}
              onChange={(event) => setConfirmed(event.currentTarget.checked)}
              className="mt-1 size-4 shrink-0 accent-primary"
            />
            <span>
              I understand that accepting transfers ownership and future usage billing
              responsibility to me.
            </span>
          </label>
          <div className="flex flex-wrap gap-2">
            <Button disabled={busy || !confirmed} onClick={() => void respond('accept')}>
              Accept ownership
            </Button>
            <Button variant="secondary" disabled={busy} onClick={() => setConfirmAction('decline')}>
              Decline transfer
            </Button>
          </div>
        </div>
      ) : (
        <Button
          variant="danger"
          className="self-start"
          disabled={busy}
          onClick={() => setConfirmAction('cancel')}
        >
          Cancel transfer request
        </Button>
      )}

      <ConfirmDialog
        open={confirmAction !== null}
        title={confirmTitle}
        description={
          confirmAction === 'decline'
            ? `Decline the request to become the owner of ${request.widgetName}?`
            : `Cancel the pending ownership transfer for ${request.widgetName}?`
        }
        confirmLabel={confirmAction === 'decline' ? 'Confirm decline' : 'Cancel request'}
        destructive
        loading={busy}
        onCancel={() => setConfirmAction(null)}
        onConfirm={() => {
          if (confirmAction) void respond(confirmAction);
        }}
      />
    </Page>
  );
}
