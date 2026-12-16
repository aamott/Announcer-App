/**
 * Sign-in screen: email/password + Google SSO. Client validation prevents
 * avoidable round trips; server failures are mapped to safe human copy and
 * focus-managed separately from inline field errors.
 */
import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Button } from '@announceit/ui';
import {
  isTurnstileSubmissionBlocked,
  TurnstileSlot,
  type TurnstileState,
} from '../../auth/TurnstileSlot.js';
import { signInWithGoogle, signInWithPassword } from '../../auth/authApi.js';
import { rememberAgentConsent, takeAgentConsent } from '../../auth/agentConsentResume.js';
import { mapAuthError, type AuthErrorCopy } from '../../auth/authErrors.js';
import { validateCurrentPassword, validateEmail } from '../../auth/authValidation.js';
import { AuthDivider, AuthLayout, authClasses } from './AuthLayout.js';
import {
  AuthBusyIndicator,
  AuthInputField,
  AuthServerError,
  useDesktopAutofocus,
} from './AuthFormPrimitives.js';

interface LocationState {
  readonly from?: string;
}

type SignInField = 'email' | 'password';
type SignInFieldErrors = Partial<Record<SignInField, string>>;

export function SignInPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as LocationState | null)?.from ?? '/overview';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [captchaToken, setCaptchaToken] = useState<string | undefined>(undefined);
  const [turnstileState, setTurnstileState] = useState<TurnstileState>('loading');
  const [busy, setBusy] = useState(false);
  const [serverError, setServerError] = useState<AuthErrorCopy | null>(null);
  const [fieldErrors, setFieldErrors] = useState<SignInFieldErrors>({});

  useDesktopAutofocus('email');

  function clearFieldError(field: SignInField) {
    setFieldErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  }

  function validateForm(): boolean {
    const nextErrors: SignInFieldErrors = {};
    const emailError = validateEmail(email);
    const passwordError = validateCurrentPassword(password);
    if (emailError) nextErrors.email = emailError;
    if (passwordError) nextErrors.password = passwordError;
    setFieldErrors(nextErrors);

    const firstInvalid = (['email', 'password'] as const).find((field) => nextErrors[field]);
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
      await signInWithPassword({
        email: email.trim(),
        password,
        ...(captchaToken ? { captchaToken } : {}),
      });
      // The session listener flips status to authenticated; navigate eagerly.
      navigate(from, { replace: true });
    } catch (error) {
      setServerError(
        mapAuthError(error, 'We could not sign you in right now. Try again in a moment.'),
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleGoogle() {
    setBusy(true);
    setServerError(null);
    try {
      rememberAgentConsent(from);
      await signInWithGoogle();
      // Redirects away to Google; nothing else to do here.
    } catch (error) {
      takeAgentConsent();
      setServerError(
        mapAuthError(error, 'We could not start Google sign-in. Try again in a moment.'),
      );
      setBusy(false);
    }
  }

  const turnstileBlocked = isTurnstileSubmissionBlocked(turnstileState, captchaToken);

  return (
    <AuthLayout
      title="Sign in"
      subtitle="Welcome back to AnnounceIt."
      footer={
        <span>
          New here?{' '}
          <Link className={authClasses.link} to="/signup">
            Create an account
          </Link>
        </span>
      }
    >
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
            labelAction={
              <Link className={authClasses.link} to="/reset-password">
                Forgot your password?
              </Link>
            }
            type="password"
            autoComplete="current-password"
            enterKeyHint="go"
            required
            value={password}
            error={fieldErrors.password}
            onChange={(event) => {
              setPassword(event.target.value);
              clearFieldError('password');
              setServerError(null);
            }}
          />

          <TurnstileSlot
            action="signin"
            onToken={setCaptchaToken}
            onError={() => setCaptchaToken(undefined)}
            onExpire={() => setCaptchaToken(undefined)}
            onStateChange={setTurnstileState}
          />

          <Button type="submit" fullWidth disabled={busy || turnstileBlocked}>
            {busy ? (
              <>
                <AuthBusyIndicator /> Signing in…
              </>
            ) : (
              'Sign in'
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
