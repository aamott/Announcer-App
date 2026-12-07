import { describe, expect, it } from 'vitest';
import { mapAuthError } from './authErrors.js';

function authError(message: string, code: string, status = 400): Error {
  return Object.assign(new Error(message), { code, status });
}

describe('mapAuthError', () => {
  it('maps invalid credentials without rendering the Supabase diagnostic', () => {
    const copy = mapAuthError(
      authError('Invalid login credentials', 'invalid_credentials'),
      'Fallback.',
    );
    expect(copy).toEqual({ kind: 'invalid-credentials', message: 'Incorrect email or password.' });
  });

  it('maps unverified email with a verify-email action', () => {
    const copy = mapAuthError(authError('Email not confirmed', 'email_not_confirmed'), 'Fallback.');
    expect(copy.kind).toBe('unverified-email');
    expect(copy.action).toBe('verify-email');
  });

  it('maps rate limits and network failures to human copy', () => {
    expect(
      mapAuthError(authError('Too many requests', 'over_request_rate_limit', 429), 'Fallback.')
        .kind,
    ).toBe('rate-limited');
    expect(mapAuthError(new TypeError('fetch failed'), 'Fallback.')).toMatchObject({
      kind: 'network',
    });
  });

  it('maps captcha, weak-password, and expired-reset failures', () => {
    expect(mapAuthError(authError('Captcha failed', 'captcha_failed'), 'Fallback.').kind).toBe(
      'captcha',
    );
    expect(mapAuthError(authError('Weak password', 'weak_password'), 'Fallback.').kind).toBe(
      'weak-password',
    );
    expect(
      mapAuthError(authError('Auth session missing', 'session_not_found'), 'Fallback.', {
        missingSessionMeansExpiredReset: true,
      }),
    ).toMatchObject({ kind: 'expired-reset', action: 'reset-password' });
    expect(
      mapAuthError(authError('Auth session missing', 'session_not_found'), 'Fallback.'),
    ).toMatchObject({ kind: 'generic', message: 'Fallback.' });
  });

  it('uses the flow-specific fallback for unknown failures instead of raw details', () => {
    const copy = mapAuthError(new Error('database xyzzy constraint failed'), 'Safe flow fallback.');
    expect(copy).toEqual({ kind: 'generic', message: 'Safe flow fallback.' });
  });
});
