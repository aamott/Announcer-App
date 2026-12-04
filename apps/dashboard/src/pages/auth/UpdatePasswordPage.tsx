/**
 * Password reset — update step. Reached from the emailed recovery link, which
 * establishes a short-lived recovery session that authorizes the password change.
 */
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button, Input, StatusMessage } from '@announceit/ui';
import { updatePassword } from '../../auth/authApi.js';
import { AuthLayout, authClasses } from './AuthLayout.js';

/** Minimum password length enforced client-side (Supabase enforces its own too). */
const MIN_PASSWORD_LENGTH = 8;

export function UpdatePasswordPage() {
  const navigate = useNavigate();

  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const passwordsMismatch = confirm.length > 0 && password !== confirm;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
      return;
    }
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }

    setBusy(true);
    try {
      await updatePassword(password);
      setDone(true);
      // Recovery session is now a full session; send them into the app shortly.
      window.setTimeout(() => navigate('/overview', { replace: true }), 1200);
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : 'Unable to update your password. Request a new reset link and try again.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout
      title="Choose a new password"
      footer={
        <Link className={authClasses.link} to="/signin">
          Back to sign in
        </Link>
      }
    >
      {done ? (
        <StatusMessage tone="success">
          Your password has been updated. Redirecting you to the dashboard…
        </StatusMessage>
      ) : (
        <>
          {error ? <StatusMessage tone="error">{error}</StatusMessage> : null}
          <form className={authClasses.form} onSubmit={handleSubmit} noValidate>
            <div className={authClasses.field}>
              <label className={authClasses.label} htmlFor="password">
                New password
              </label>
              <Input
                id="password"
                type="password"
                autoComplete="new-password"
                required
                minLength={MIN_PASSWORD_LENGTH}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <span className={authClasses.hint}>At least {MIN_PASSWORD_LENGTH} characters.</span>
            </div>

            <div className={authClasses.field}>
              <label className={authClasses.label} htmlFor="confirm">
                Confirm new password
              </label>
              <Input
                id="confirm"
                type="password"
                autoComplete="new-password"
                required
                aria-invalid={passwordsMismatch}
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
              />
              {passwordsMismatch ? (
                <span className={authClasses.hint}>Passwords do not match.</span>
              ) : null}
            </div>

            <Button type="submit" fullWidth disabled={busy}>
              {busy ? 'Updating…' : 'Update password'}
            </Button>
          </form>
        </>
      )}
    </AuthLayout>
  );
}
