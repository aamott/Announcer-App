/**
 * Unit tests for worker-level behavior (offline): the 500 error sanitizer and
 * the unauthenticated-but-signature-verified webhook wiring.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import worker from './index.js';
import type { Env } from './env.js';

const baseEnv: Env = {
  SUPABASE_URL: 'https://db.test',
  SUPABASE_ANON_KEY: 'anon',
  SUPABASE_SERVICE_ROLE_KEY: 'service',
  STRIPE_SECRET_KEY: 'sk_test_x',
  ALLOWED_ORIGINS: 'http://localhost:5173',
  ALLOW_DEV_AUTH: 'true',
};

function authed(method: string, path: string): Request {
  return new Request(`https://api.test${path}`, {
    method,
    headers: { 'X-Dev-User-Id': 'user-1', Origin: 'http://localhost:5173' },
  });
}

describe('500 error sanitization', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('returns a generic internal_error and never leaks internal details', async () => {
    const sensitive = 'getSubscription failed: 401 service_role key sk-secret leaked';
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error(sensitive);
      }),
    );
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const res = await worker.fetch(authed('GET', '/billing/status'), baseEnv);

    expect(res.status).toBe(500);
    const body = (await res.json()) as { error: string };
    expect(body.error).toBe('internal_error');
    expect(JSON.stringify(body)).not.toContain('service_role');
    // Details are logged server-side instead.
    expect(consoleSpy).toHaveBeenCalled();
    consoleSpy.mockRestore();
  });
});

describe('collaboration error shape', () => {
  it('serializes the machine-readable ownership-transfer code alongside human copy', async () => {
    const req = new Request('https://api.test/widgets/not-a-widget/ownership', {
      method: 'POST',
      headers: {
        'X-Dev-User-Id': 'user-1',
        Origin: 'http://localhost:5173',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        newOwnerUserId: '00000000-0000-4000-8000-000000000002',
        confirmed: true,
      }),
    });

    const res = await worker.fetch(req, baseEnv);

    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({
      error: 'A valid widget id, new owner user id, and confirmation are required.',
      code: 'ownership_transfer_invalid_input',
    });
  });
});

describe('malformed JSON body handling', () => {
  it('returns a typed 400 for unparseable JSON on a body-reading route', async () => {
    const req = new Request('https://api.test/billing/payg', {
      method: 'POST',
      headers: {
        'X-Dev-User-Id': 'user-1',
        Origin: 'http://localhost:5173',
        'Content-Type': 'application/json',
      },
      body: '{not valid json',
    });
    const res = await worker.fetch(req, baseEnv);

    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: string };
    expect(body.error).toBe('Invalid JSON request body.');
  });

  it('returns a typed 400 for well-formed JSON that is not an object', async () => {
    const req = new Request('https://api.test/billing/payg', {
      method: 'POST',
      headers: {
        'X-Dev-User-Id': 'user-1',
        Origin: 'http://localhost:5173',
        'Content-Type': 'application/json',
      },
      body: '[1, 2, 3]',
    });
    const res = await worker.fetch(req, baseEnv);

    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: string };
    expect(body.error).toBe('Invalid JSON request body.');
  });
});

describe('verified-email enforcement', () => {
  afterEach(() => vi.unstubAllGlobals());

  function supabaseAuthed(path: string): Request {
    return new Request(`https://api.test${path}`, {
      headers: { Authorization: 'Bearer supabase-token', Origin: 'http://localhost:5173' },
    });
  }

  it('rejects a Supabase token with no email_confirmed_at', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({ id: 'user-1', email: 'u@example.com' })),
    );
    const res = await worker.fetch(supabaseAuthed('/billing/status'), {
      ...baseEnv,
      ALLOW_DEV_AUTH: 'false',
    });

    expect(res.status).toBe(403);
    await expect(res.json()).resolves.toEqual({ error: 'email_not_verified' });
  });

  it.each([
    [
      'a confirmed email',
      { id: 'user-1', email: 'u@example.com', email_confirmed_at: '2026-01-01T00:00:00Z' },
    ],
    [
      'a confirmed email with a pending new_email',
      {
        id: 'user-1',
        email: 'u@example.com',
        email_confirmed_at: '2026-01-01T00:00:00Z',
        new_email: 'new@example.com',
      },
    ],
  ])('admits a Supabase token with %s past the auth gate', async (_label, supabaseUser) => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json(supabaseUser)),
    );
    const res = await worker.fetch(supabaseAuthed('/billing/status'), {
      ...baseEnv,
      ALLOW_DEV_AUTH: 'false',
    });

    // Past the gate means whatever the handler does next — never 401/403.
    expect(res.status).not.toBe(401);
    expect(res.status).not.toBe(403);
  });
});

describe('request body size limit', () => {
  function paygRequest(body?: string): Request {
    return new Request('https://api.test/billing/payg', {
      method: 'POST',
      headers: {
        'X-Dev-User-Id': 'user-1',
        Origin: 'http://localhost:5173',
        'Content-Type': 'application/json',
      },
      ...(body === undefined ? {} : { body }),
    });
  }

  it('enforces the byte cap even with a spoofed Content-Length and streamed body', async () => {
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(
          new TextEncoder().encode(JSON.stringify({ pad: 'x'.repeat(40 * 1024) })),
        );
        controller.close();
      },
    });
    const req = new Request('https://api.test/billing/payg', {
      method: 'POST',
      headers: {
        'X-Dev-User-Id': 'user-1',
        Origin: 'http://localhost:5173',
        'Content-Type': 'application/json',
        'Content-Length': '10',
      },
      body: stream,
      ...({ duplex: 'half' } as RequestInit),
    });

    const res = await worker.fetch(req, baseEnv);
    expect(res.status).toBe(413);
    await expect(res.json()).resolves.toEqual({ error: 'Request body is too large.' });
  });

  it('returns a typed 413 for a JSON body over 32 KB', async () => {
    const res = await worker.fetch(
      paygRequest(JSON.stringify({ pad: 'x'.repeat(40 * 1024) })),
      baseEnv,
    );

    expect(res.status).toBe(413);
    await expect(res.json()).resolves.toEqual({ error: 'Request body is too large.' });
  });

  it('returns a typed 400 for an empty body rather than a 500', async () => {
    const res = await worker.fetch(paygRequest(), baseEnv);

    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({ error: 'Invalid JSON request body.' });
  });

  it('accepts a JSON body at the 32 KB boundary', async () => {
    const res = await worker.fetch(
      paygRequest(JSON.stringify({ pad: 'x'.repeat(30 * 1024) })),
      baseEnv,
    );

    expect(res.status).not.toBe(413);
    await expect(res.json()).resolves.not.toEqual({ error: 'Invalid JSON request body.' });
  });
});

describe('hosted billing routes', () => {
  it.each(['checkout', 'portal'])('rejects anonymous requests to %s', async (route) => {
    const request = new Request(`https://api.test/billing/${route}`, { method: 'POST' });
    const response = await worker.fetch(request, baseEnv);
    expect(response.status).toBe(401);
  });

  it('rejects Free as a hosted purchase', async () => {
    const request = new Request(authed('POST', '/billing/checkout'), {
      body: JSON.stringify({ tier: 'free' }),
    });
    const response = await worker.fetch(request, baseEnv);
    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ error: 'Unknown paid tier.' });
  });

  it('returns the online billing availability error from the portal route', async () => {
    const response = await worker.fetch(authed('POST', '/billing/portal'), baseEnv);
    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toEqual({
      error: 'Online billing is temporarily unavailable.',
    });
  });
});

describe('webhook wiring', () => {
  it('routes POST /billing/webhook without requiring user auth', async () => {
    // No auth headers at all; without a configured secret the handler itself
    // must fail closed with webhook_not_configured — proving the request
    // reached the webhook handler rather than the 401 auth gate.
    const res = await worker.fetch(
      new Request('https://api.test/billing/webhook', { method: 'POST', body: '{}' }),
      { ...baseEnv, ALLOW_DEV_AUTH: 'false' },
    );
    expect(res.status).toBe(500);
    const body = (await res.json()) as { error: string };
    expect(body.error).toBe('webhook_not_configured');
  });

  it('still rejects unauthenticated requests to protected routes', async () => {
    const res = await worker.fetch(
      new Request('https://api.test/billing/status', { method: 'GET' }),
      { ...baseEnv, ALLOW_DEV_AUTH: 'false' },
    );
    expect(res.status).toBe(401);
  });
});
