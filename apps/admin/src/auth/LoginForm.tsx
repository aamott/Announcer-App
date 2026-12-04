/**
 * Admin sign-in form (WP-13).
 *
 * Email/password only — there is no admin signup flow. Admin users are
 * provisioned manually (set `is_admin = true` in the DB). Server-side
 * `requireAdmin()` is the authoritative check; this form just authenticates.
 */
import { useState, type FormEvent } from 'react';
import { Button, Input, StatusMessage, Spinner } from '@announceit/ui';
import { signIn } from './supabaseClient.js';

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
    <form
      className="mx-auto my-8 flex w-full max-w-sm flex-col gap-3"
      onSubmit={handleSubmit}
      aria-label="Admin sign in"
    >
      <h2 className="text-center text-heading font-semibold">Admin Sign In</h2>
      <p className="text-center text-caption text-muted">
        Admin access only. Contact your administrator for credentials.
      </p>

      {error ? <StatusMessage tone="error">{error}</StatusMessage> : null}

      <label className="text-caption font-semibold" htmlFor="admin-email">
        Email
      </label>
      <Input
        id="admin-email"
        type="email"
        required
        autoComplete="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        disabled={loading}
      />

      <label className="text-caption font-semibold" htmlFor="admin-password">
        Password
      </label>
      <Input
        id="admin-password"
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
