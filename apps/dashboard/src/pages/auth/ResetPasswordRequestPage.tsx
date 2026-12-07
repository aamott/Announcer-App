/**
 * Password reset — request step. Sends a reset email that links back to the
 * update-password screen. Success copy is deliberately generic so the flow
 * cannot reveal whether an address has an account.
 */
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Button, StatusMessage } from '@announceit/ui';
import {
  isTurnstileSubmissionBlocked,
  TurnstileSlot,
  type TurnstileState,
} from '../../auth/TurnstileSlot.js';
import { requestPasswordReset } from '../../auth/authApi.js';
import { mapAuthError, type AuthErrorCopy } from '../../auth/authErrors.js';
import { validateEmail } from '../../auth/authValidation.js';
import { AuthLayout, authClasses } from './AuthLayout.js';
import {
  AuthBusyIndicator,
  AuthInputField,
  AuthServerError,
  useDesktopAutofocus,
} from './AuthFormPrimitives.js';

export function ResetPasswordRequestPage() {
  const [email, setEmail] = useState('');
  const [captchaToken, setCaptchaToken] = useState<string | undefined>(undefined);
  const [turnstileState, setTurnstileState] = useState<TurnstileState>('loading');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [serverError, setServerError] = useState<AuthErrorCopy | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);

  useDesktopAutofocus('email');

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setServerError(null);

    const validationError = validateEmail(email);
    setEmailError(validationError);
    if (validationError) {
      document.getElementById('email')?.focus();
      return;
    }
    if (isTurnstileSubmissionBlocked(turnstileState, captchaToken)) return;

    setBusy(true);
    try {
      await requestPasswordReset(email.trim(), captchaToken);
      setSent(true);
    } catch (error) {
      setServerError(
        mapAuthError(error, 'We could not send the reset email right now. Try again in a moment.'),
      );
    } finally {
      setBusy(false);
    }
  }

  const turnstileBlocked = isTurnstileSubmissionBlocked(turnstileState, captchaToken);

  return (
    <AuthLayout
      title="Reset your password"
      subtitle="We'll email you a link to choose a new password."
      footer={
        <Link className={authClasses.link} to="/signin">
          Back to sign in
        </Link>
      }
    >
      {sent ? (
        <StatusMessage tone="success">
          If an account exists for {email.trim()}, a password reset link is on its way. Check your
          inbox.
        </StatusMessage>
      ) : (
        <>
          {serverError ? <AuthServerError copy={serverError} /> : null}
          <form onSubmit={handleSubmit} noValidate aria-busy={busy}>
            <fieldset className={authClasses.form} disabled={busy}>
              <AuthInputField
                id="email"
                label="Email"
                type="email"
                autoComplete="email"
                autoCapitalize="none"
                spellCheck={false}
                enterKeyHint="go"
                required
                value={email}
                error={emailError}
                onChange={(event) => {
                  setEmail(event.target.value);
                  setEmailError(null);
                  setServerError(null);
                }}
              />

              <TurnstileSlot
                action="password_reset"
                onToken={setCaptchaToken}
                onError={() => setCaptchaToken(undefined)}
                onExpire={() => setCaptchaToken(undefined)}
                onStateChange={setTurnstileState}
              />

              <Button type="submit" fullWidth disabled={busy || turnstileBlocked}>
                {busy ? (
                  <>
                    <AuthBusyIndicator /> Sending…
                  </>
                ) : (
                  'Send reset link'
                )}
              </Button>
            </fieldset>
          </form>
        </>
      )}
    </AuthLayout>
  );
}
