/** Recipient-facing review and response page for a widget invitation. */
import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import type { InvitationReview } from '@announceit/types';
import { Button, Spinner, StatusMessage } from '@announceit/ui';
import { useSession } from '../auth/SessionContext.js';
import { invalidateWidgetRoles } from '../auth/widgetMembershipApi.js';
import { ApiError, api } from '../api/client.js';
import { COLLABORATOR_ROLE_COPY } from '../sharing/roleCopy.js';
import { AuthLayout, authClasses } from './auth/AuthLayout.js';

interface InvitationResult {
  readonly widgetId: string;
}

function dateLabel(value: string): string {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(value));
}

export function InviteReviewPage() {
  const { token = '' } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { status: sessionStatus, user, signOut } = useSession();
  const resumePath = `${location.pathname}${location.search}`;
  const [review, setReview] = useState<InvitationReview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [declineConfirm, setDeclineConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [requestVersion, setRequestVersion] = useState(0);

  useEffect(() => {
    setLoading(true);
    setReview(null);
    setError(null);
    setUnavailable(false);
    setDeclineConfirm(false);
    if (sessionStatus === 'loading') return;
    let cancelled = false;

    void api
      .getOptionalAuth<InvitationReview>(`/invites/${encodeURIComponent(token)}`)
      .then((result) => {
        if (!cancelled) setReview(result);
      })
      .catch((cause: unknown) => {
        if (cancelled) return;
        if (cause instanceof ApiError && cause.status === 404) {
          setUnavailable(true);
        } else {
          setError('We could not load this invitation. Try again in a moment.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [sessionStatus, token, user?.email, requestVersion]);

  async function signInAsInvitee(): Promise<void> {
    setBusy(true);
    try {
      await signOut();
      void navigate('/signin', { state: { from: resumePath } });
    } catch {
      setError('We could not switch accounts. Try signing out and opening the invitation again.');
    } finally {
      setBusy(false);
    }
  }

  async function acceptInvitation(): Promise<void> {
    if (!review) return;
    setBusy(true);
    setError(null);
    try {
      const result = await api.post<InvitationResult>(
        `/invites/${encodeURIComponent(token)}/accept`,
        {},
      );
      invalidateWidgetRoles();
      void navigate(`/widgets/${encodeURIComponent(result.widgetId)}`, { replace: true });
    } catch (cause: unknown) {
      setError(mutationError(cause));
    } finally {
      setBusy(false);
    }
  }

  async function declineInvitation(): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      await api.postOptionalAuth<InvitationResult>(
        `/invites/${encodeURIComponent(token)}/decline`,
        { confirmed: true },
      );
      setReview((current) => (current ? { ...current, state: 'declined' } : current));
      setDeclineConfirm(false);
    } catch (cause: unknown) {
      setError(mutationError(cause));
    } finally {
      setBusy(false);
    }
  }

  const footer = (
    <Link className={authClasses.link} to="/overview">
      Back to AnnounceIt
    </Link>
  );

  if (sessionStatus === 'loading' || loading) {
    return (
      <AuthLayout title="Review invitation" footer={footer}>
        <Spinner label="Loading invitation" />
      </AuthLayout>
    );
  }

  if (unavailable) {
    return (
      <AuthLayout title="Invitation unavailable" footer={footer}>
        <p className="m-0 text-body text-muted">
          This invitation is unavailable. It may have expired or been withdrawn.
        </p>
      </AuthLayout>
    );
  }

  if (error && !review) {
    return (
      <AuthLayout title="Review invitation" footer={footer}>
        <StatusMessage tone="error">{error}</StatusMessage>
        <Button variant="secondary" onClick={() => setRequestVersion((version) => version + 1)}>
          Try again
        </Button>
      </AuthLayout>
    );
  }

  if (!review) return null;

  if (review.state === 'accepted' && review.viewer !== 'recipient') {
    return (
      <AuthLayout title="Invitation unavailable" footer={footer}>
        <p className="m-0 text-body text-muted">This invitation is no longer available.</p>
      </AuthLayout>
    );
  }

  if (review.state !== 'pending') {
    return (
      <AuthLayout title={stateTitle(review.state)} footer={footer}>
        {error ? <StatusMessage tone="error">{error}</StatusMessage> : null}
        <p className="m-0 text-body text-muted">{stateDescription(review.state)}</p>
        {review.state === 'accepted' ? (
          <Link className={authClasses.link} to={`/widgets/${encodeURIComponent(review.widgetId)}`}>
            Open {review.widgetName}
          </Link>
        ) : null}
      </AuthLayout>
    );
  }

  const roleCopy = COLLABORATOR_ROLE_COPY[review.role];
  const wrongAccount = review.viewer === 'wrong_account';
  const anonymous = review.viewer === 'anonymous';
  const unverified = review.viewer === 'unverified';

  return (
    <AuthLayout title="Review invitation" footer={footer}>
      {error ? <StatusMessage tone="error">{error}</StatusMessage> : null}
      <p className="m-0 text-body text-foreground">
        <strong>{review.inviterName ?? review.inviterEmail}</strong> invited you to collaborate on{' '}
        <strong>{review.widgetName}</strong>.
      </p>
      <section
        className="rounded-control border border-border bg-canvas p-4"
        aria-label="Access details"
      >
        <p className="m-0 text-caption font-semibold text-foreground">{roleCopy.label}</p>
        <p className="mt-1 text-caption text-muted">{roleCopy.description}</p>
        {roleCopy.warning ? (
          <p className="mt-2 text-caption text-warning">{roleCopy.warning}</p>
        ) : null}
        <p className="mt-3 text-caption text-muted">
          Invitation sent {dateLabel(review.invitedAt)} · Expires {dateLabel(review.expiresAt)}
        </p>
      </section>

      {wrongAccount ? (
        <StatusMessage tone="warning">
          This invitation was sent to {review.email}. You are signed in as{' '}
          {review.signedInEmail ?? user?.email ?? 'another account'}.
        </StatusMessage>
      ) : null}
      {unverified ? (
        <StatusMessage tone="warning">
          Verify your email address before accepting this invitation. After verification, return to
          this page.
        </StatusMessage>
      ) : null}

      {anonymous ? (
        <div className="flex flex-col gap-3">
          <Link
            className="
              inline-flex min-h-11 items-center justify-center rounded-control bg-primary px-4
              text-body font-semibold text-primary-contrast
            "
            to="/signin"
            state={{ from: resumePath }}
          >
            Sign in to accept
          </Link>
          <p className="m-0 text-center text-caption text-muted">
            Need an account?{' '}
            <Link className={authClasses.link} to="/signup" target="_blank" rel="noreferrer">
              Create one in a new tab
            </Link>
            , verify your email, then return here.
          </p>
        </div>
      ) : null}

      {wrongAccount ? (
        <Button
          variant="secondary"
          fullWidth
          onClick={() => void signInAsInvitee()}
          disabled={busy}
        >
          Sign in as {review.email}
        </Button>
      ) : null}
      {unverified ? (
        <Link className={authClasses.link} to="/verify-email">
          Go to email verification
        </Link>
      ) : null}
      {review.viewer === 'recipient' ? (
        <Button fullWidth onClick={() => void acceptInvitation()} disabled={busy}>
          {busy ? 'Accepting…' : 'Accept invitation'}
        </Button>
      ) : null}

      {!declineConfirm ? (
        <Button
          variant="secondary"
          fullWidth
          onClick={() => setDeclineConfirm(true)}
          disabled={busy}
        >
          Decline invitation
        </Button>
      ) : (
        <div className="rounded-control border border-border p-4">
          <p className="m-0 text-body text-foreground">Decline this invitation?</p>
          <div className="mt-3 flex flex-wrap justify-end gap-2">
            <Button variant="secondary" onClick={() => setDeclineConfirm(false)} disabled={busy}>
              Keep invitation
            </Button>
            <Button variant="danger" onClick={() => void declineInvitation()} disabled={busy}>
              {busy ? 'Declining…' : 'Confirm decline'}
            </Button>
          </div>
        </div>
      )}
    </AuthLayout>
  );
}

function mutationError(cause: unknown): string {
  if (cause instanceof ApiError) {
    if (cause.status === 401) return 'Sign in to accept this invitation.';
    if (cause.status === 403)
      return 'This invitation is for a different account or needs a verified email.';
    if (cause.status === 404)
      return 'This invitation is unavailable. It may have expired or been withdrawn.';
    if (cause.status === 409)
      return 'This invitation changed while you were reviewing it. Reload the page and try again.';
  }
  return 'We could not update this invitation. Try again in a moment.';
}

function stateTitle(state: InvitationReview['state']): string {
  switch (state) {
    case 'accepted':
      return 'Invitation accepted';
    case 'declined':
      return 'Invitation declined';
    case 'revoked':
      return 'Invitation withdrawn';
    case 'expired':
      return 'Invitation expired';
    case 'pending':
      return 'Review invitation';
  }
}

function stateDescription(state: InvitationReview['state']): string {
  switch (state) {
    case 'accepted':
      return 'You already have access to this widget.';
    case 'declined':
      return 'This invitation has been declined.';
    case 'revoked':
      return 'The owner withdrew this invitation.';
    case 'expired':
      return 'This invitation expired. Ask the owner to send a new one.';
    case 'pending':
      return '';
  }
}
