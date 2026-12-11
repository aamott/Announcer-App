/**
 * Password reset — update step. Reached from the emailed recovery link, which
 * establishes a short-lived recovery session that authorizes the password change.
 */
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button, StatusMessage } from '@announceit/ui';
import { updatePassword } from '../../auth/authApi.js';
import { mapAuthError, type AuthErrorCopy } from '../../auth/authErrors.js';
import { validateNewPassword, validatePasswordConfirmation } from '../../auth/authValidation.js';
import { AuthLayout, authClasses } from './AuthLayout.js';
import {
  AuthBusyIndicator,
  AuthInputField,
  AuthServerError,
  useDesktopAutofocus,
} from './AuthFormPrimitives.js';

type UpdatePasswordField = 'password' | 'confirm';
type UpdatePasswordErrors = Partial<Record<UpdatePasswordField, string>>;

export function UpdatePasswordPage() {
  const navigate = useNavigate();

  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [serverError, setServerError] = useState<AuthErrorCopy | null>(null);
  const [fieldErrors, setFieldErrors] = useState<UpdatePasswordErrors>({});

  useDesktopAutofocus('password');

  // Pending success redirect. Cleared on unmount so a user who navigates away
  // (e.g. via "Back to sign in") within the redirect window is not yanked back.
  const redirectTimer = useRef<number | undefined>(undefined);
  useEffect(() => {
    return () => window.clearTimeout(redirectTimer.current);
  }, []);

  function clearFieldError(field: UpdatePasswordField) {
    setFieldErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  }

  function validateForm(): boolean {
    const nextErrors: UpdatePasswordErrors = {};
    const passwordError = validateNewPassword(password);
    const confirmError = validatePasswordConfirmation(password, confirm);
    if (passwordError) nextErrors.password = passwordError;
    if (confirmError) nextErrors.confirm = confirmError;
    setFieldErrors(nextErrors);

    const firstInvalid = (['password', 'confirm'] as const).find((field) => nextErrors[field]);
    if (firstInvalid) {
      document.getElementById(firstInvalid)?.focus();
      return false;
    }
    return true;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setServerError(null);
    if (!validateForm()) return;

    setBusy(true);
    try {
      await updatePassword(password);
      setDone(true);
      // Recovery session is now a full session; send them into the app shortly.
      redirectTimer.current = window.setTimeout(
        () => navigate('/overview', { replace: true }),
        1200,
      );
    } catch (error) {
      setServerError(
        mapAuthError(
          error,
          'We could not update your password. Request a new reset link and try again.',
          { missingSessionMeansExpiredReset: true },
        ),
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
          {serverError ? <AuthServerError copy={serverError} /> : null}
          <form onSubmit={handleSubmit} noValidate aria-busy={busy}>
            <fieldset className={authClasses.form} disabled={busy}>
              <AuthInputField
                id="password"
                label="New password"
                type="password"
                autoComplete="new-password"
                enterKeyHint="next"
                required
                value={password}
                error={fieldErrors.password}
                hint="At least 8 characters."
                onChange={(event) => {
                  setPassword(event.target.value);
                  clearFieldError('password');
                  clearFieldError('confirm');
                  setServerError(null);
                }}
              />

              <AuthInputField
                id="confirm"
                label="Confirm new password"
                type="password"
                autoComplete="new-password"
                enterKeyHint="go"
                required
                value={confirm}
                error={fieldErrors.confirm}
                onChange={(event) => {
                  setConfirm(event.target.value);
                  clearFieldError('confirm');
                  setServerError(null);
                }}
              />

              <Button type="submit" fullWidth disabled={busy}>
                {busy ? (
                  <>
                    <AuthBusyIndicator /> Updating…
                  </>
                ) : (
                  'Update password'
                )}
              </Button>
            </fieldset>
          </form>
        </>
      )}
    </AuthLayout>
  );
}
