/**
 * Account — narrow identity/security page (plan:billing-analytics-account-refresh;
 * visual spec: plans/ui-overhaul/mockup/account.html).
 *
 * Approach A from the exploration: a dedicated, deep-linkable settings page —
 * it does NOT collapse into the user menu. The page stays small and honest:
 *
 * - Profile is a readout only. Display-name editing is not implemented in the
 *   backend, so no dead input/save control renders.
 * - Email shows the real verification state. Unverified sessions are normally
 *   redirected to /verify-email before reaching this page, but the state is
 *   still rendered honestly (with a real resend action) rather than assumed.
 * - Sign-in & security carries only real affordances: password reset uses the
 *   existing auth flow, and sign out is a normal-emphasis action — leaving a
 *   session is not destructive, so it is never danger-styled.
 * - There is deliberately NO danger zone: the domain model has no account-
 *   deletion lifecycle, so nothing destructive is invented here.
 * - The "Sharing" section is a reserved integration point owned by
 *   `plan:collaboration-inbox` — it renders nothing until that story lands.
 */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { avatarInitials, Badge, Button, StatusMessage } from '@announceit/ui';
import { useSession } from '../auth/SessionContext.js';
import { resendVerification } from '../auth/authApi.js';
import { Page } from '../components/Page.js';
import { TIER_DISPLAY_NAMES } from '../billing/billingCopy.js';

const sectionClasses = 'rounded-card border border-border bg-surface p-4 shadow-card md:p-5';
const rowActionLinkClasses = 'text-caption font-semibold text-primary underline';

export function AccountPage() {
  const { user, tier, emailVerified, signOut } = useSession();
  const displayName = user?.displayName ?? user?.email ?? 'Account';
  const email = user?.email ?? '';

  return (
    <Page title="Account" subtitle="Profile and sign-in settings.">
      <div className="mx-auto flex w-full max-w-narrow flex-col gap-5">
        {/* Profile — readout only; editing is not implemented, so no dead controls. */}
        <section className={sectionClasses} aria-label="Profile">
          <h2 className="m-0 text-title font-semibold text-foreground">Profile</h2>
          <div className="mt-3 flex items-center gap-3">
            <span
              aria-hidden="true"
              className="
                flex size-11 shrink-0 items-center justify-center rounded-full bg-primary text-body
                font-bold text-primary-contrast
              "
            >
              {avatarInitials(displayName)}
            </span>
            <div className="min-w-0">
              <p className="m-0 text-body font-semibold wrap-anywhere text-foreground">
                {displayName}
              </p>
              <p className="m-0 text-caption wrap-anywhere text-muted">
                {email} · {TIER_DISPLAY_NAMES[tier]} plan
              </p>
            </div>
          </div>
        </section>

        {/* Email — real verification state; resend is wired to the real auth API. */}
        <EmailSection email={email} emailVerified={emailVerified} />

        {/* Sign-in & security — real affordances only, no invented danger zone. */}
        <section className={sectionClasses} aria-label="Sign-in and security">
          <h2 className="m-0 text-title font-semibold text-foreground">Sign-in &amp; security</h2>
          <div className="mt-3 flex flex-col divide-y divide-border">
            <div className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div>
                <p className="m-0 text-body font-semibold text-foreground">Password</p>
                <p className="m-0 text-caption text-muted">
                  Resetting emails you a link to choose a new password.
                </p>
              </div>
              <Link to="/reset-password" className={rowActionLinkClasses}>
                Reset password
              </Link>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div>
                <p className="m-0 text-body font-semibold text-foreground">Current session</p>
                <p className="m-0 text-caption text-muted">This browser</p>
              </div>
              {/* Sign out is normal emphasis, not danger: leaving a session is
                  not a destructive act. */}
              <Button
                variant="secondary"
                className="px-3 py-1.5 text-caption"
                onClick={() => void signOut()}
              >
                Sign out
              </Button>
            </div>
          </div>
        </section>

        {/* Workspace — shortcuts matter most on phones, where Billing and
            Analytics are not in the bottom navigation. */}
        <section className={sectionClasses} aria-label="Workspace">
          <h2 className="m-0 text-title font-semibold text-foreground">Workspace</h2>
          <dl className="m-0 mt-3 flex flex-col gap-2.5 text-caption">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <dt className="text-muted">Plan</dt>
              <dd className="m-0 flex items-center gap-3">
                <span className="font-semibold text-foreground">{TIER_DISPLAY_NAMES[tier]}</span>
                <Link to="/billing" className={rowActionLinkClasses}>
                  Open billing
                </Link>
              </dd>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <dt className="text-muted">Usage trends</dt>
              <dd className="m-0">
                <Link to="/analytics" className={rowActionLinkClasses}>
                  Open analytics
                </Link>
              </dd>
            </div>
          </dl>
        </section>

        {import.meta.env.VITE_AGENT_OAUTH_ENABLED === 'true' ? (
          <section className={sectionClasses} aria-label="Agent connections">
            <h2 className="m-0 text-title font-semibold text-foreground">Agent connections</h2>
            <Link className={rowActionLinkClasses} to="/account/agents">
              Connect or manage an agent
            </Link>
          </section>
        ) : null}

        {/* Reserved integration point for the Sharing section. */}
        <SharingSection />
      </div>
    </Page>
  );
}

function EmailSection({
  email,
  emailVerified,
}: {
  readonly email: string;
  readonly emailVerified: boolean;
}) {
  const [resendState, setResendState] = useState<'idle' | 'busy' | 'sent' | 'error'>('idle');

  async function handleResend() {
    setResendState('busy');
    try {
      await resendVerification(email);
      setResendState('sent');
    } catch {
      setResendState('error');
    }
  }

  return (
    <section className={sectionClasses} aria-label="Email">
      <h2 className="m-0 text-title font-semibold text-foreground">Email</h2>
      {emailVerified ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Badge tone="success">✓ Verified</Badge>
          <span className="text-body wrap-anywhere text-foreground">{email}</span>
        </div>
      ) : (
        <div className="mt-3 flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="warning">Not verified</Badge>
            <span className="text-body wrap-anywhere text-foreground">{email}</span>
          </div>
          <p className="m-0 text-caption text-muted">
            Verify your email to secure account recovery.
          </p>
          {resendState === 'sent' ? (
            <StatusMessage tone="success">Verification email sent. Check your inbox.</StatusMessage>
          ) : (
            <div className="flex flex-col gap-2">
              {resendState === 'error' ? (
                <StatusMessage tone="error">
                  Could not send the verification email. Try again.
                </StatusMessage>
              ) : null}
              <div>
                <Button
                  variant="secondary"
                  className="px-3 py-1.5 text-caption"
                  disabled={resendState === 'busy'}
                  onClick={() => void handleResend()}
                >
                  Resend verification
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

/**
 * RESERVED INTEGRATION POINT — Sharing.
 *
 * `plan:collaboration-inbox` owns this section and its data (pending
 * invitations, widgets shared with me, Leave). It deliberately renders
 * nothing until that story lands — no placeholder invitations or memberships.
 * When the story ships, mount the section here, after Workspace.
 */
function SharingSection() {
  return null;
}
