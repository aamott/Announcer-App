/**
 * Sign-in screen: email/password + Google SSO. Turnstile is rendered via the
 * WP-15 slot and its token (when present) is forwarded to Supabase.
 */
import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Button, StatusMessage } from '@announceit/ui';
import { TurnstileSlot } from '../../auth/TurnstileSlot.js';
import { signInWithGoogle, signInWithPassword } from '../../auth/authApi.js';
import { AuthLayout } from './AuthLayout.js';
import styles from './auth.module.css';

interface LocationState {
  readonly from?: string;
}

export function SignInPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as LocationState | null)?.from ?? '/overview';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [captchaToken, setCaptchaToken] = useState<string | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await signInWithPassword({ email, password, ...(captchaToken ? { captchaToken } : {}) });
      // The session listener flips status to authenticated; navigate eagerly.
      navigate(from, { replace: true });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to sign in.');
    } finally {
      setBusy(false);
    }
  }

  async function handleGoogle() {
    setBusy(true);
    setError(null);
    try {
      await signInWithGoogle();
      // Redirects away to Google; nothing else to do here.
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to start Google sign-in.');
      setBusy(false);
    }
  }

  return (
    <AuthLayout
      title="Sign in"
      subtitle="Welcome back to AnnounceIt."
      footer={
        <>
          <span>
            New here?{' '}
            <Link className={styles.link} to="/signup">
              Create an account
            </Link>
          </span>
          <Link className={styles.link} to="/reset-password">
            Forgot your password?
          </Link>
        </>
      }
    >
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

        <div className={styles.field}>
          <label className={styles.label} htmlFor="password">
            Password
          </label>
          <input
            id="password"
            className={styles.input}
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>

        <TurnstileSlot
          action="signin"
          onToken={setCaptchaToken}
          onExpire={() => setCaptchaToken(undefined)}
        />

        <Button type="submit" fullWidth disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
        </Button>
      </form>

      <div className={styles.divider}>or</div>

      <Button variant="secondary" fullWidth onClick={handleGoogle} disabled={busy}>
        Continue with Google
      </Button>
    </AuthLayout>
  );
}
