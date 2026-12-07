/**
 * Maps authentication failures to stable, human copy. Supabase error strings are
 * diagnostic values, not product copy, and may contain implementation details;
 * they must never be rendered directly in auth cards.
 */

export type AuthErrorKind =
  | 'invalid-credentials'
  | 'unverified-email'
  | 'rate-limited'
  | 'network'
  | 'captcha'
  | 'account-exists'
  | 'weak-password'
  | 'expired-reset'
  | 'invalid-email'
  | 'generic';

export type AuthErrorAction = 'verify-email' | 'reset-password' | 'signin';

export interface AuthErrorCopy {
  readonly kind: AuthErrorKind;
  readonly message: string;
  readonly action?: AuthErrorAction;
}

export interface AuthErrorMappingOptions {
  /** Recovery links use a session whose absence means the link is unusable/expired. */
  readonly missingSessionMeansExpiredReset?: boolean;
}

interface AuthErrorDetails {
  readonly message: string;
  readonly code: string;
  readonly status: number | null;
}

/** Extracts the stable diagnostic fields Supabase/auth-js exposes without typing to one subclass. */
function readErrorDetails(error: unknown): AuthErrorDetails {
  if (typeof error !== 'object' || error === null) {
    return { message: '', code: '', status: null };
  }
  const record = error as Record<string, unknown>;
  return {
    message: typeof record['message'] === 'string' ? record['message'] : '',
    code: typeof record['code'] === 'string' ? record['code'] : '',
    status: typeof record['status'] === 'number' ? record['status'] : null,
  };
}

function includesAny(haystack: string, needles: readonly string[]): boolean {
  return needles.some((needle) => haystack.includes(needle));
}

/**
 * Converts an unknown thrown auth failure into safe UI copy.
 *
 * @param error - Error thrown by Supabase/auth-js or the network layer.
 * @param fallback - Flow-specific generic copy used when the failure is unknown.
 */
export function mapAuthError(
  error: unknown,
  fallback: string,
  options: AuthErrorMappingOptions = {},
): AuthErrorCopy {
  const details = readErrorDetails(error);
  const diagnostic = `${details.code} ${details.message}`.toLowerCase();

  if (details.code === 'invalid_credentials' || diagnostic.includes('invalid login credentials')) {
    return { kind: 'invalid-credentials', message: 'Incorrect email or password.' };
  }

  if (details.code === 'email_not_confirmed' || diagnostic.includes('email not confirmed')) {
    return {
      kind: 'unverified-email',
      message: 'Your email address is not verified yet.',
      action: 'verify-email',
    };
  }

  if (
    details.status === 429 ||
    includesAny(diagnostic, ['rate_limit', 'rate limit', 'too many requests'])
  ) {
    return {
      kind: 'rate-limited',
      message: 'Too many attempts. Wait a few minutes, then try again.',
    };
  }

  if (diagnostic.includes('captcha')) {
    return {
      kind: 'captcha',
      message: 'The security check could not be verified. Try again.',
    };
  }

  if (
    details.status === 0 ||
    (details.status !== null &&
      [502, 503, 504, 520, 521, 522, 523, 524, 530].includes(details.status)) ||
    includesAny(diagnostic, [
      'failed to fetch',
      'fetch failed',
      'network request failed',
      'networkerror',
      'connection error',
    ])
  ) {
    return {
      kind: 'network',
      message:
        'We could not reach the authentication service. Check your connection and try again.',
    };
  }

  if (
    details.code === 'user_already_exists' ||
    details.code === 'email_exists' ||
    includesAny(diagnostic, ['user already registered', 'already been registered'])
  ) {
    return {
      kind: 'account-exists',
      message: 'We could not create an account with that email. Try signing in instead.',
      action: 'signin',
    };
  }

  if (details.code === 'weak_password' || diagnostic.includes('weak password')) {
    return {
      kind: 'weak-password',
      message: 'Choose a stronger password. Use at least 8 characters.',
    };
  }

  const missingRecoverySession =
    options.missingSessionMeansExpiredReset === true &&
    includesAny(diagnostic, ['auth session missing', 'session_not_found']);
  if (
    includesAny(diagnostic, ['otp_expired', 'token has expired', 'token expired']) ||
    missingRecoverySession ||
    (diagnostic.includes('expired') && diagnostic.includes('link'))
  ) {
    return {
      kind: 'expired-reset',
      message: 'That reset link has expired or already been used. Request a new link.',
      action: 'reset-password',
    };
  }

  if (diagnostic.includes('invalid email')) {
    return { kind: 'invalid-email', message: 'Enter a valid email address.' };
  }

  return { kind: 'generic', message: fallback };
}
