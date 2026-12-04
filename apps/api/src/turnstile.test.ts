import { afterEach, describe, expect, it, vi } from 'vitest';
import { requireTurnstile, TURNSTILE_TOKEN_HEADER, verifyTurnstile } from './turnstile.js';
import type { Env } from './env.js';

/** Minimal siteverify Response stub. */
function siteverify(body: { success: boolean; 'error-codes'?: string[] }, ok = true): Response {
  return { ok, status: ok ? 200 : 500, json: async () => body } as unknown as Response;
}

const baseEnv: Env = {
  SUPABASE_URL: 'https://db.test',
  SUPABASE_ANON_KEY: 'anon',
  SUPABASE_SERVICE_ROLE_KEY: 'service',
  STRIPE_SECRET_KEY: 'sk_test_x',
  ALLOWED_ORIGINS: 'http://localhost:5173',
  PAYG_CENTS_PER_VIEW: '0.05',
  ALLOW_DEV_AUTH: 'false',
};

describe('verifyTurnstile', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('bypasses verification when no secret is configured (dev)', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const result = await verifyTurnstile('any-token', undefined);
    expect(result).toEqual({ success: true, bypassed: true, errorCodes: [] });
    // Bypass must not hit the network.
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('fails closed when a secret is set but no token is provided', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const result = await verifyTurnstile(null, 'secret');
    expect(result.success).toBe(false);
    expect(result.bypassed).toBe(false);
    expect(result.errorCodes).toContain('missing-input-response');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('verifies a valid token against Cloudflare and posts the secret + response', async () => {
    const fetchSpy = vi.fn(async (_url: string, _init?: { body?: unknown }) =>
      siteverify({ success: true }),
    );
    vi.stubGlobal('fetch', fetchSpy);

    const result = await verifyTurnstile('good-token', 'secret', '203.0.113.1');
    expect(result.success).toBe(true);
    expect(result.bypassed).toBe(false);

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const body = String(fetchSpy.mock.calls[0]?.[1]?.body ?? '');
    expect(body).toContain('secret=secret');
    expect(body).toContain('response=good-token');
    expect(body).toContain('remoteip=203.0.113.1');
  });

  it('returns Cloudflare error codes for an invalid token', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => siteverify({ success: false, 'error-codes': ['invalid-input-response'] })),
    );
    const result = await verifyTurnstile('bad-token', 'secret');
    expect(result.success).toBe(false);
    expect(result.errorCodes).toContain('invalid-input-response');
  });

  it('fails closed on a non-200 siteverify response', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => siteverify({ success: false }, false)),
    );
    const result = await verifyTurnstile('token', 'secret');
    expect(result.success).toBe(false);
    expect(result.errorCodes).toContain('http-500');
  });

  it('fails closed (does not throw) on a network error', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('network down');
      }),
    );
    const result = await verifyTurnstile('token', 'secret');
    expect(result.success).toBe(false);
    expect(result.errorCodes).toContain('internal-error');
  });
});

describe('requireTurnstile', () => {
  afterEach(() => vi.unstubAllGlobals());

  function request(headers: Record<string, string> = {}): Request {
    return new Request('https://api.test/auth/signup', { method: 'POST', headers });
  }

  it('allows the request through in dev (no secret configured)', async () => {
    const err = await requireTurnstile(request(), baseEnv);
    expect(err).toBeNull();
  });

  it('rejects with 403 when a token fails verification', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => siteverify({ success: false, 'error-codes': ['x'] })),
    );
    const env: Env = { ...baseEnv, TURNSTILE_SECRET_KEY: 'secret' };
    const err = await requireTurnstile(request({ [TURNSTILE_TOKEN_HEADER]: 'bad' }), env);
    expect(err).toEqual({ status: 403, message: 'turnstile_verification_failed' });
  });

  it('allows the request when the token verifies', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => siteverify({ success: true })),
    );
    const env: Env = { ...baseEnv, TURNSTILE_SECRET_KEY: 'secret' };
    const err = await requireTurnstile(request({ [TURNSTILE_TOKEN_HEADER]: 'good' }), env);
    expect(err).toBeNull();
  });
});
