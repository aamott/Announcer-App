import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { ApiError as ApiErrorType } from './client.js';

// Hoisted so the module mock can be installed before the client imports it.
const mocks = vi.hoisted(() => ({
  getDashboardSupabase: vi.fn(),
  getSession: vi.fn(),
}));

vi.mock('../auth/supabaseClient.js', () => ({
  getDashboardSupabase: mocks.getDashboardSupabase,
}));

const { api, ApiError } = await import('./client.js');

const fetchMock = vi.fn();

function mockSession(session: { access_token: string } | null, error?: Error): void {
  mocks.getSession.mockResolvedValue({ data: { session }, error: error ?? null });
  mocks.getDashboardSupabase.mockReturnValue({
    auth: { getSession: mocks.getSession },
  } as unknown as SupabaseClient);
}

function mockJsonResponse(body: unknown = { ok: true }): void {
  fetchMock.mockResolvedValue(
    new Response(JSON.stringify(body), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    }),
  );
}

function sentHeaders(): Record<string, string> {
  const init = fetchMock.mock.calls[0]?.[1] as RequestInit | undefined;
  return (init?.headers ?? {}) as Record<string, string>;
}

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('api client authentication', () => {
  it('sends the current Supabase access token as a Bearer token in production', async () => {
    vi.stubEnv('DEV', false);
    // Even when present, the dev identity must never be used outside dev builds.
    vi.stubEnv('VITE_DEV_USER_ID', 'dev-user');
    vi.stubGlobal('fetch', fetchMock);
    mockSession({ access_token: 'supabase-access-token' });
    mockJsonResponse();

    await expect(api.get<{ ok: boolean }>('/billing/status')).resolves.toEqual({ ok: true });

    expect(mocks.getSession).toHaveBeenCalledTimes(1);
    expect(sentHeaders()).toMatchObject({
      'Content-Type': 'application/json',
      Authorization: 'Bearer supabase-access-token',
    });
    expect(sentHeaders()['X-Dev-User-Id']).toBeUndefined();
  });

  it('normalizes trailing slashes in the configured API base URL', async () => {
    vi.stubEnv('DEV', false);
    vi.stubEnv('VITE_API_BASE_URL', 'https://api.example.com/');
    vi.stubGlobal('fetch', fetchMock);
    mockSession({ access_token: 'supabase-access-token' });
    mockJsonResponse();

    await api.get('/billing/status');

    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.example.com/billing/status',
      expect.objectContaining({ method: 'GET' }),
    );
  });

  it('prefers a real Bearer token over the dev fallback in development', async () => {
    vi.stubEnv('DEV', true);
    vi.stubEnv('VITE_DEV_USER_ID', 'dev-user');
    vi.stubGlobal('fetch', fetchMock);
    mockSession({ access_token: 'dev-session-token' });
    mockJsonResponse();

    await api.get('/billing/status');

    expect(sentHeaders().Authorization).toBe('Bearer dev-session-token');
    expect(sentHeaders()['X-Dev-User-Id']).toBeUndefined();
  });

  it('uses X-Dev-User-Id only as a development fallback when no session exists', async () => {
    vi.stubEnv('DEV', true);
    vi.stubEnv('VITE_DEV_USER_ID', 'dev-user');
    vi.stubGlobal('fetch', fetchMock);
    mockSession(null);
    mockJsonResponse();

    await api.post('/billing/payg', { enabled: true });

    expect(sentHeaders()['X-Dev-User-Id']).toBe('dev-user');
    expect(sentHeaders().Authorization).toBeUndefined();
  });

  it('fails with a useful 401 before fetch when production has no session', async () => {
    vi.stubEnv('DEV', false);
    vi.stubEnv('VITE_DEV_USER_ID', 'dev-user');
    vi.stubGlobal('fetch', fetchMock);
    mockSession(null);

    const failure = await api.get('/billing/status').catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(ApiError);
    expect((failure as ApiErrorType).status).toBe(401);
    expect((failure as ApiErrorType).message).toContain('Authentication is required');
    expect((failure as ApiErrorType).message).toContain('Sign in');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('reports session refresh failure as an unauthorized error without fetching', async () => {
    vi.stubEnv('DEV', false);
    vi.stubGlobal('fetch', fetchMock);
    mockSession(null, new Error('refresh token expired'));

    const failure = await api.get('/billing/status').catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(ApiError);
    expect((failure as ApiErrorType).status).toBe(401);
    expect((failure as ApiErrorType).message).toContain('refresh token expired');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('allows invitation requests without a session and sends one when available', async () => {
    vi.stubEnv('DEV', false);
    vi.stubGlobal('fetch', fetchMock);
    mockSession(null);
    mockJsonResponse();

    await api.getOptionalAuth('/invites/token');
    expect(sentHeaders().Authorization).toBeUndefined();

    fetchMock.mockClear();
    mockSession({ access_token: 'invitee-token' });
    mockJsonResponse();
    await api.postOptionalAuth('/invites/token/decline', { confirmed: true });
    expect(sentHeaders().Authorization).toBe('Bearer invitee-token');
  });
});
