/**
 * Password reset — request step. Sends a reset email that links back to the
 * update-password screen. Always reports success generically to avoid leaking
 * which addresses have accounts.
 */
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Button, StatusMessage } from '@announceit/ui';
import { TurnstileSlot } from '../../auth/TurnstileSlot.js';
import { requestPasswordReset } from '../../auth/authApi.js';
import { AuthLayout } from './AuthLayout.js';
import styles from './auth.module.css';

export function ResetPasswordRequestPage() {
  const [email, setEmail] = useState('');
  const [captchaToken, setCaptchaToken] = useState<string | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await requestPasswordReset(email, captchaToken);
      setSent(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to send the reset email.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout
      title="Reset your password"
      subtitle="We'll email you a link to choose a new password."
      footer={
        <Link className={styles.link} to="/signin">
          Back to sign in
        </Link>
      }
    >
      {sent ? (
        <StatusMessage tone="success">
          If an account exists for {email}, a password reset link is on its way. Check your inbox.
        </StatusMessage>
      ) : (
        <>
          {error ? <StatusMessage tone="error">{error}</StatusMessage> : null}
          <form className={styles.form} onSubmit={handleSubmit} noValidate>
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

            <TurnstileSlot
              action="password_reset"
              onToken={setCaptchaToken}
              onExpire={() => setCaptchaToken(undefined)}
            />

            <Button type="submit" fullWidth disabled={busy}>
              {busy ? 'Sending…' : 'Send reset link'}
            </Button>
          </form>
        </>
      )}
    </AuthLayout>
  );
}
