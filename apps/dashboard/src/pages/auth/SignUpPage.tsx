/**
 * Sign-up screen: email/password (with confirmation) + optional display name,
 * plus Google SSO. Email verification is required, so a successful password
 * sign-up routes to the verify-email screen.
 */
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button, StatusMessage } from '@announceit/ui';
import { TurnstileSlot } from '../../auth/TurnstileSlot.js';
import { signInWithGoogle, signUpWithPassword } from '../../auth/authApi.js';
import { AuthLayout } from './AuthLayout.js';
import styles from './auth.module.css';

/** Minimum password length enforced client-side (Supabase enforces its own too). */
const MIN_PASSWORD_LENGTH = 8;

export function SignUpPage() {
  const navigate = useNavigate();

  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [captchaToken, setCaptchaToken] = useState<string | undefined>(undefined);
  const [busy, setBusy] = useState(false);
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
      const { needsVerification } = await signUpWithPassword({
        email,
        password,
        ...(displayName.trim() ? { displayName: displayName.trim() } : {}),
        ...(captchaToken ? { captchaToken } : {}),
      });
      if (needsVerification) {
        navigate('/verify-email', { replace: true, state: { email } });
      } else {
        navigate('/overview', { replace: true });
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to create your account.');
    } finally {
      setBusy(false);
    }
  }

  async function handleGoogle() {
    setBusy(true);
    setError(null);
    try {
      await signInWithGoogle();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to start Google sign-in.');
      setBusy(false);
    }
  }

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Start publishing announcements in minutes."
      footer={
        <span>
          Already have an account?{' '}
          <Link className={styles.link} to="/signin">
            Sign in
          </Link>
        </span>
      }
    >
      {error ? <StatusMessage tone="error">{error}</StatusMessage> : null}

      <form className={styles.form} onSubmit={handleSubmit} noValidate>
        <div className={styles.field}>
          <label className={styles.label} htmlFor="displayName">
            Name <span className={styles.hint}>(optional)</span>
          </label>
          <input
            id="displayName"
            className={styles.input}
            type="text"
            autoComplete="name"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
          />
        </div>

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

        <div className={styles.field}>
          <label className={styles.label} htmlFor="password">
            Password
          </label>
          <input
            id="password"
            className={styles.input}
            type="password"
            autoComplete="new-password"
            required
            minLength={MIN_PASSWORD_LENGTH}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <span className={styles.hint}>At least {MIN_PASSWORD_LENGTH} characters.</span>
        </div>

        <div className={styles.field}>
          <label className={styles.label} htmlFor="confirm">
            Confirm password
          </label>
          <input
            id="confirm"
            className={styles.input}
            type="password"
            autoComplete="new-password"
            required
            aria-invalid={passwordsMismatch}
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
          />
          {passwordsMismatch ? <span className={styles.hint}>Passwords do not match.</span> : null}
        </div>

        <TurnstileSlot
          action="signup"
          onToken={setCaptchaToken}
          onExpire={() => setCaptchaToken(undefined)}
        />

        <Button type="submit" fullWidth disabled={busy}>
          {busy ? 'Creating account…' : 'Create account'}
        </Button>
      </form>

      <div className={styles.divider}>or</div>

      <Button variant="secondary" fullWidth onClick={handleGoogle} disabled={busy}>
        Continue with Google
      </Button>
    </AuthLayout>
  );
}
