/**
 * Sign-up screen: email/password (with confirmation) + optional display name,
 * plus Google SSO. Client validation is inline and local; server failures are
 * mapped to human copy without exposing raw Supabase diagnostics.
 */
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '@announceit/ui';
import {
  isTurnstileSubmissionBlocked,
  TurnstileSlot,
  type TurnstileState,
} from '../../auth/TurnstileSlot.js';
import { signInWithGoogle, signUpWithPassword } from '../../auth/authApi.js';
import { mapAuthError, type AuthErrorCopy } from '../../auth/authErrors.js';
import {
  validateEmail,
  validateNewPassword,
  validatePasswordConfirmation,
} from '../../auth/authValidation.js';
import { AuthDivider, AuthLayout, authClasses } from './AuthLayout.js';
import {
  AuthBusyIndicator,
  AuthInputField,
  AuthServerError,
  useDesktopAutofocus,
} from './AuthFormPrimitives.js';

type SignUpField = 'email' | 'password' | 'confirm';
type SignUpFieldErrors = Partial<Record<SignUpField, string>>;

export function SignUpPage() {
  const navigate = useNavigate();

  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [captchaToken, setCaptchaToken] = useState<string | undefined>(undefined);
  const [turnstileState, setTurnstileState] = useState<TurnstileState>('loading');
  const [busy, setBusy] = useState(false);
  const [serverError, setServerError] = useState<AuthErrorCopy | null>(null);
  const [fieldErrors, setFieldErrors] = useState<SignUpFieldErrors>({});

  // Email is the first required field; the optional name stays ahead in tab order.
  useDesktopAutofocus('email');

  function clearFieldError(field: SignUpField) {
    setFieldErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  }

  function validateForm(): boolean {
    const nextErrors: SignUpFieldErrors = {};
    const emailError = validateEmail(email);
    const passwordError = validateNewPassword(password);
    const confirmError = validatePasswordConfirmation(password, confirm);
    if (emailError) nextErrors.email = emailError;
    if (passwordError) nextErrors.password = passwordError;
    if (confirmError) nextErrors.confirm = confirmError;
    setFieldErrors(nextErrors);

    const firstInvalid = (['email', 'password', 'confirm'] as const).find(
      (field) => nextErrors[field],
    );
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
    if (isTurnstileSubmissionBlocked(turnstileState, captchaToken)) return;

    setBusy(true);
    try {
      const { needsVerification } = await signUpWithPassword({
        email: email.trim(),
        password,
        ...(displayName.trim() ? { displayName: displayName.trim() } : {}),
        ...(captchaToken ? { captchaToken } : {}),
      });
      if (needsVerification) {
        await navigate('/verify-email', { replace: true, state: { email: email.trim() } });
      } else {
        await navigate('/overview', { replace: true });
      }
    } catch (error) {
      setServerError(
        mapAuthError(error, 'We could not create your account right now. Try again in a moment.'),
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleGoogle() {
    setBusy(true);
    setServerError(null);
    try {
      await signInWithGoogle();
    } catch (error) {
      setServerError(
        mapAuthError(error, 'We could not start Google sign-in. Try again in a moment.'),
      );
      setBusy(false);
    }
  }

  const turnstileBlocked = isTurnstileSubmissionBlocked(turnstileState, captchaToken);

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Free to start. Live on your site in about 5 minutes."
      promise="Update your website from your phone — without touching your website."
      footer={
        <span>
          Already have an account?{' '}
          <Link className={authClasses.link} to="/signin">
            Sign in
          </Link>
        </span>
      }
    >
      {serverError ? <AuthServerError copy={serverError} /> : null}

      <form onSubmit={handleSubmit} noValidate aria-busy={busy}>
        <fieldset className={authClasses.form} disabled={busy}>
          <AuthInputField
            id="displayName"
            label={
              <>
                Name <span className={authClasses.hint}>(optional)</span>
              </>
            }
            type="text"
            autoComplete="name"
            enterKeyHint="next"
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
          />

          <AuthInputField
            id="email"
            label="Email"
            type="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            enterKeyHint="next"
            required
            value={email}
            error={fieldErrors.email}
            onChange={(event) => {
              setEmail(event.target.value);
              clearFieldError('email');
              setServerError(null);
            }}
          />

          <AuthInputField
            id="password"
            label="Password"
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
            label="Confirm password"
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

          <TurnstileSlot
            action="signup"
            onToken={setCaptchaToken}
            onError={() => setCaptchaToken(undefined)}
            onExpire={() => setCaptchaToken(undefined)}
            onStateChange={setTurnstileState}
          />

          <Button type="submit" fullWidth disabled={busy || turnstileBlocked}>
            {busy ? (
              <>
                <AuthBusyIndicator /> Creating account…
              </>
            ) : (
              'Create account'
            )}
          </Button>
        </fieldset>
      </form>

      <AuthDivider>or</AuthDivider>

      <Button variant="secondary" fullWidth onClick={handleGoogle} disabled={busy}>
        Continue with Google
      </Button>
    </AuthLayout>
  );
}
