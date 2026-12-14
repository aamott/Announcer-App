/**
 * Verify-email screen. Returning visibility/focus re-checks the server-backed
 * verification state automatically; the manual button remains as a fallback for
 * users whose mail client or tab flow does not share storage with this tab.
 */
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Button, StatusMessage } from '@announceit/ui';
import { resendVerification } from '../../auth/authApi.js';
import { mapAuthError, type AuthErrorCopy } from '../../auth/authErrors.js';
import { validateEmail } from '../../auth/authValidation.js';
import { useSession } from '../../auth/SessionContext.js';
import { AuthLayout, authClasses } from './AuthLayout.js';
import { AuthBusyIndicator, AuthInputField, AuthServerError } from './AuthFormPrimitives.js';

interface LocationState {
  readonly email?: string;
}

type CheckTrigger = 'automatic' | 'manual';

const UNCONFIRMED_COPY =
  'We can’t confirm it yet. The link may take a moment — or open the email on this device and try again.';

/** Small token-colored envelope shown only on the verification interstitial. */
function EmailVisual() {
  return (
    <div
      aria-hidden="true"
      className="flex size-12 items-center justify-center rounded-full bg-info text-info-contrast"
    >
      <svg
        className="size-6"
        viewBox="0 0 20 20"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <rect x="2.5" y="4.5" width="15" height="11" rx="1.5" />
        <path d="m3 6 7 5.5L17 6" />
      </svg>
    </div>
  );
}

export function VerifyEmailPage() {
  const { status, user, refresh, signOut } = useSession();
  const location = useLocation();
  const navigate = useNavigate();
  const stateEmail = (location.state as LocationState | null)?.email;
  const knownEmail = user?.email ?? stateEmail ?? '';

  const [email, setEmail] = useState(knownEmail);
  const [emailEdited, setEmailEdited] = useState(false);
  const [resendBusy, setResendBusy] = useState(false);
  const [checkBusy, setCheckBusy] = useState(false);
  const [startOverBusy, setStartOverBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [serverError, setServerError] = useState<AuthErrorCopy | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);
  const checkInFlight = useRef(false);

  // Session bootstrap can supply the address after first render; do not clobber
  // an address the user has already typed in the fallback input.
  useEffect(() => {
    if (!emailEdited && knownEmail) setEmail(knownEmail);
  }, [knownEmail, emailEdited]);

  const runVerificationCheck = useCallback(
    async (trigger: CheckTrigger) => {
      if (status === 'authenticated' || checkInFlight.current) return;
      checkInFlight.current = true;
      setCheckBusy(true);
      if (trigger === 'manual') setServerError(null);

      try {
        const nextStatus = await refresh();
        if (nextStatus !== 'authenticated' && trigger === 'manual') {
          setServerError({ kind: 'generic', message: UNCONFIRMED_COPY });
        }
      } catch (error) {
        if (trigger === 'manual') {
          setServerError(
            mapAuthError(
              error,
              'We could not check verification right now. Try again in a moment.',
            ),
          );
        }
      } finally {
        checkInFlight.current = false;
        setCheckBusy(false);
      }
    },
    [refresh, status],
  );

  // The canonical loop: click the email link elsewhere, return to this tab, and
  // have verification resolve without another tap. Listen to both visibility
  // and focus because browser/tab-switch behavior differs across platforms.
  useEffect(() => {
    const recheck = () => {
      if (document.visibilityState === 'visible') void runVerificationCheck('automatic');
    };
    window.addEventListener('focus', recheck);
    document.addEventListener('visibilitychange', recheck);
    return () => {
      window.removeEventListener('focus', recheck);
      document.removeEventListener('visibilitychange', recheck);
    };
  }, [runVerificationCheck]);

  async function handleResend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice(null);
    setServerError(null);

    const validationError = validateEmail(email);
    setEmailError(validationError);
    if (validationError) {
      document.getElementById('email')?.focus();
      return;
    }

    setResendBusy(true);
    try {
      const normalizedEmail = email.trim();
      await resendVerification(normalizedEmail);
      setNotice(
        `If an account exists for ${normalizedEmail}, a fresh verification link is on its way.`,
      );
    } catch (error) {
      setServerError(
        mapAuthError(
          error,
          'We could not resend the verification email right now. Try again in a moment.',
        ),
      );
    } finally {
      setResendBusy(false);
    }
  }

  async function handleStartOver() {
    setStartOverBusy(true);
    setServerError(null);
    try {
      await signOut();
      await navigate('/signup', { replace: true });
    } catch (error) {
      setServerError(mapAuthError(error, 'We could not restart signup. Try again in a moment.'));
    } finally {
      setStartOverBusy(false);
    }
  }

  // Already verified — no reason to stay here. Hooks above must run before this
  // conditional navigation so the hook order never changes between renders.
  if (status === 'authenticated') return <Navigate to="/overview" replace />;

  const showEmailInput = knownEmail.length === 0;
  const anyBusy = resendBusy || checkBusy || startOverBusy;

  return (
    <AuthLayout
      title="Check your email"
      visual={<EmailVisual />}
      subtitle={
        knownEmail ? (
          <>
            We sent a verification link to{' '}
            <span className="font-semibold text-foreground">{knownEmail}</span>. Click it, then come
            back here — this page will continue on its own.
          </>
        ) : (
          'We sent you a verification link. Click it, then come back here — this page will continue on its own.'
        )
      }
      footer={
        <Link className={authClasses.link} to="/signin">
          Back to sign in
        </Link>
      }
    >
      <div
        className="
          flex items-center gap-2 rounded-control border border-border bg-canvas px-3 py-2.5
          text-caption text-muted
        "
        role="status"
      >
        <AuthBusyIndicator />
        {checkBusy
          ? 'Checking verification…'
          : 'Watching for verification… no need to tap anything.'}
      </div>

      {notice ? <StatusMessage tone="success">{notice}</StatusMessage> : null}
      {serverError ? <AuthServerError copy={serverError} /> : null}

      <Button onClick={() => void runVerificationCheck('manual')} fullWidth disabled={anyBusy}>
        {checkBusy ? (
          <>
            <AuthBusyIndicator /> Checking…
          </>
        ) : (
          'I’ve verified — continue'
        )}
      </Button>

      <form onSubmit={handleResend} noValidate aria-busy={resendBusy}>
        <fieldset className={authClasses.form} disabled={anyBusy}>
          {showEmailInput ? (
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
                setEmailEdited(true);
                setEmailError(null);
                setServerError(null);
              }}
            />
          ) : null}

          <p className="text-center text-caption text-muted">
            Didn’t get it? Check spam, or{' '}
            <button type="submit" className={authClasses.link}>
              {resendBusy ? (
                <>
                  <AuthBusyIndicator /> Sending…
                </>
              ) : (
                'resend the email'
              )}
            </button>
            .
          </p>
        </fieldset>
      </form>

      <p className="text-center text-caption text-muted">
        Wrong address?{' '}
        <button
          type="button"
          className={authClasses.link}
          onClick={() => void handleStartOver()}
          disabled={anyBusy}
        >
          {startOverBusy ? 'Signing out…' : 'Sign out and start over'}
        </button>
      </p>
    </AuthLayout>
  );
}
