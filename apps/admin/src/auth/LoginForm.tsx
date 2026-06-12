/**
 * Admin sign-in form (WP-13).
 *
 * Email/password only — there is no admin signup flow. Admin users are
 * provisioned manually (set `is_admin = true` in the DB). Server-side
 * `requireAdmin()` is the authoritative check; this form just authenticates.
 */
import { useState, type FormEvent } from 'react';
import { Button, StatusMessage, Spinner } from '@announceit/ui';
import { signIn } from './supabaseClient.js';
import styles from './LoginForm.module.css';

export function LoginForm() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const result = await signIn(email, password);
    setLoading(false);
    if (result.error) {
      setError(result.error);
    }
    // On success, the session context will pick up the auth state change.
  }

  return (
    <form className={styles.form} onSubmit={handleSubmit} aria-label="Admin sign in">
      <h2 className={styles.heading}>Admin Sign In</h2>
      <p className={styles.subheading}>
        Admin access only. Contact your administrator for credentials.
      </p>

      {error ? <StatusMessage tone="error">{error}</StatusMessage> : null}

      <label className={styles.label} htmlFor="admin-email">
        Email
      </label>
      <input
        id="admin-email"
        className={styles.input}
        type="email"
        required
        autoComplete="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        disabled={loading}
      />

      <label className={styles.label} htmlFor="admin-password">
        Password
      </label>
      <input
        id="admin-password"
        className={styles.input}
        type="password"
        required
        autoComplete="current-password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        disabled={loading}
      />

      <Button type="submit" fullWidth disabled={loading}>
        {loading ? <Spinner label="Signing in" /> : 'Sign In'}
      </Button>
    </form>
  );
}
