/**
 * Verify-email screen. Shown after sign-up (when verification is required) and
 * to any signed-in-but-unverified session. Lets the user resend the verification
 * email and re-check their status once they've clicked the link.
 */
import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { Button, StatusMessage } from '@announceit/ui';
import { resendVerification } from '../../auth/authApi.js';
import { useSession } from '../../auth/SessionContext.js';
import { AuthLayout } from './AuthLayout.js';
import styles from './auth.module.css';

interface LocationState {
  readonly email?: string;
}

export function VerifyEmailPage() {
  const { status, user, refresh } = useSession();
  const location = useLocation();
  const stateEmail = (location.state as LocationState | null)?.email;
  const knownEmail = user?.email ?? stateEmail ?? '';

  const [email, setEmail] = useState(knownEmail);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Already verified — no reason to stay here.
  if (status === 'authenticated') return <Navigate to="/overview" replace />;

  async function handleResend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setNotice(null);
    setError(null);
    try {
      await resendVerification(email);
      setNotice('Verification email sent. Please check your inbox.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to resend the verification email.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout
      title="Verify your email"
      subtitle={
        knownEmail
          ? `We sent a verification link to ${knownEmail}.`
          : 'We sent you a verification link.'
      }
      footer={
        <Link className={styles.link} to="/signin">
          Back to sign in
        </Link>
      }
    >
      <StatusMessage tone="info">
        Click the link in the email to activate your account, then continue below.
      </StatusMessage>

      {notice ? <StatusMessage tone="success">{notice}</StatusMessage> : null}
      {error ? <StatusMessage tone="error">{error}</StatusMessage> : null}

      <Button onClick={() => void refresh()} fullWidth disabled={busy}>
        I&apos;ve verified — continue
      </Button>

      <div className={styles.divider}>didn&apos;t get it?</div>

      <form className={styles.form} onSubmit={handleResend} noValidate>
        <div className={styles.field}>
          <label className={styles.label} htmlFor="email">
            Email
          </label>
          <input
            id="email"
            className={styles.input}
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <Button type="submit" variant="secondary" fullWidth disabled={busy}>
          {busy ? 'Sending…' : 'Resend verification email'}
        </Button>
      </form>
    </AuthLayout>
  );
}
