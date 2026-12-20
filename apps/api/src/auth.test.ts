/** Focused tests for production bearer authentication and the dev-only override. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { authenticate } from './auth.js';
import type { Env } from './env.js';

const env = {
  SUPABASE_URL: 'https://supabase.test/',
  SUPABASE_ANON_KEY: 'anon-key',
  SUPABASE_SERVICE_ROLE_KEY: 'service-key',
  STRIPE_SECRET_KEY: 'stripe-key',
  ALLOWED_ORIGINS: 'http://localhost:5173',
  ALLOW_DEV_AUTH: 'false',
} satisfies Env;

function request(headers: Record<string, string> = {}): Request {
  return new Request('https://api.test/billing/status', { headers });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('authenticate bearer token verification', () => {
  it('verifies a bearer token through Supabase Auth and returns the user identity', async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        id: 'user-1',
        email: 'user@example.com',
        email_confirmed_at: '2026-12-13T00:00:00Z',
      }),
    })) as unknown as typeof fetch;
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      authenticate(request({ Authorization: 'Bearer access-token' }), env),
    ).resolves.toEqual({
      id: 'user-1',
      email: 'user@example.com',
      emailConfirmed: true,
      emailVerified: true,
    });

    const [url, init] = vi.mocked(fetchMock).mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://supabase.test/auth/v1/user');
    expect(init.headers).toEqual({
      apikey: 'anon-key',
      Authorization: 'Bearer access-token',
    });
  });

  it('returns null without a bearer token and does not call Supabase', async () => {
    const fetchMock = vi.fn() as unknown as typeof fetch;
    vi.stubGlobal('fetch', fetchMock);

    await expect(authenticate(request(), env)).resolves.toBeNull();
    await expect(authenticate(request({ Authorization: 'Token abc' }), env)).resolves.toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('fails closed when Supabase rejects the token', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: false, status: 401, json: async () => ({}) }) as Response),
    );

    await expect(
      authenticate(request({ Authorization: 'Bearer bad-token' }), env),
    ).resolves.toBeNull();
  });

  it('fails closed when the Auth response has no user id', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => ({ email: 'missing-id@example.com' }),
      })) as unknown as typeof fetch,
    );

    await expect(
      authenticate(request({ Authorization: 'Bearer access-token' }), env),
    ).resolves.toBeNull();
  });

  it('maps a missing email claim to null rather than inventing one', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => ({ id: 'user-1' }),
      })) as unknown as typeof fetch,
    );

    await expect(
      authenticate(request({ Authorization: 'Bearer access-token' }), env),
    ).resolves.toEqual({
      id: 'user-1',
      email: null,
      emailConfirmed: false,
      emailVerified: false,
    });
  });

  it('keeps a pending new_email verified at the account level but unconfirmed', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => ({
          id: 'user-1',
          email: 'user@example.com',
          email_confirmed_at: '2026-12-13T00:00:00Z',
          new_email: 'new@example.com',
        }),
      })) as unknown as typeof fetch,
    );

    await expect(
      authenticate(request({ Authorization: 'Bearer access-token' }), env),
    ).resolves.toEqual({
      id: 'user-1',
      email: 'user@example.com',
      emailConfirmed: false,
      emailVerified: true,
    });
  });
});

describe('authenticate dev override', () => {
  it('honors X-Dev-User-Id only when the explicit dev flag is enabled', async () => {
    const fetchMock = vi.fn() as unknown as typeof fetch;
    vi.stubGlobal('fetch', fetchMock);
    const devEnv = { ...env, ALLOW_DEV_AUTH: 'true' } satisfies Env;

    await expect(authenticate(request({ 'X-Dev-User-Id': 'dev-user' }), devEnv)).resolves.toEqual({
      id: 'dev-user',
      email: null,
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('ignores X-Dev-User-Id when the dev flag is disabled', async () => {
    const fetchMock = vi.fn() as unknown as typeof fetch;
    vi.stubGlobal('fetch', fetchMock);

    await expect(authenticate(request({ 'X-Dev-User-Id': 'dev-user' }), env)).resolves.toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
