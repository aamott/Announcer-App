import { afterEach, describe, expect, it, vi } from 'vitest';
import type { User as SupabaseAuthUser } from '@supabase/supabase-js';

// Fake Supabase auth surface; each test inspects the recorded calls.
const auth = {
  signUp: vi.fn(),
  signInWithPassword: vi.fn(),
  signInWithOAuth: vi.fn(),
  resetPasswordForEmail: vi.fn(),
  resend: vi.fn(),
  updateUser: vi.fn(),
  signOut: vi.fn(),
};

const fakeClient = { auth } as unknown as import('@supabase/supabase-js').SupabaseClient;

vi.mock('./supabaseClient.js', () => ({
  getDashboardSupabase: () => fakeClient,
  authRedirectUrl: (path: string) => `http://localhost:5173${path}`,
}));

// Imported after the mock so the module binds to the fake client.
const { mapSupabaseUser, signUpWithPassword, signInWithPassword, requestPasswordReset } =
  await import('./authApi.js');

afterEach(() => vi.clearAllMocks());

describe('mapSupabaseUser', () => {
  it('derives emailVerified from email_confirmed_at and reads display name metadata', () => {
    const supa = {
      id: 'u1',
      email: 'a@b.com',
      email_confirmed_at: '2026-01-01T00:00:00Z',
      created_at: '2025-12-01T00:00:00Z',
      user_metadata: { full_name: 'Ada Lovelace' },
    } as unknown as SupabaseAuthUser;

    const user = mapSupabaseUser(supa);
    expect(user).toMatchObject({
      id: 'u1',
      email: 'a@b.com',
      displayName: 'Ada Lovelace',
      emailVerified: true,
    });
  });

  it('treats a null email_confirmed_at as unverified', () => {
    const supa = {
      id: 'u2',
      email: 'c@d.com',
      email_confirmed_at: null,
      created_at: '2025-12-01T00:00:00Z',
      user_metadata: {},
    } as unknown as SupabaseAuthUser;
    expect(mapSupabaseUser(supa).emailVerified).toBe(false);
  });
});

describe('signUpWithPassword', () => {
  it('forwards display name + captcha token and reports verification is required', async () => {
    auth.signUp.mockResolvedValue({ data: { session: null }, error: null });

    const result = await signUpWithPassword({
      email: 'new@user.com',
      password: 'sup3rsecret',
      displayName: 'New User',
      captchaToken: 'tok-123',
    });

    expect(result.needsVerification).toBe(true);
    const arg = auth.signUp.mock.calls[0]?.[0];
    expect(arg.email).toBe('new@user.com');
    expect(arg.options.data).toEqual({ display_name: 'New User' });
    expect(arg.options.captchaToken).toBe('tok-123');
    expect(arg.options.emailRedirectTo).toContain('/signin');
  });

  it('reports no verification needed when a session is returned', async () => {
    auth.signUp.mockResolvedValue({ data: { session: { access_token: 'x' } }, error: null });
    const result = await signUpWithPassword({ email: 'a@b.com', password: 'pwpwpwpw' });
    expect(result.needsVerification).toBe(false);
    // Omits captchaToken entirely when not provided (exactOptionalPropertyTypes).
    const sentOptions = auth.signUp.mock.calls[0]?.[0]?.options ?? {};
    expect('captchaToken' in sentOptions).toBe(false);
  });
});

describe('signInWithPassword', () => {
  it('throws the Supabase error message on failure', async () => {
    auth.signInWithPassword.mockResolvedValue({
      data: {},
      error: new Error('Email not confirmed'),
    });
    await expect(signInWithPassword({ email: 'a@b.com', password: 'nope' })).rejects.toThrow(
      'Email not confirmed',
    );
  });
});

describe('requestPasswordReset', () => {
  it('points the recovery link at the update-password screen', async () => {
    auth.resetPasswordForEmail.mockResolvedValue({ data: {}, error: null });
    await requestPasswordReset('a@b.com');
    const [, options] = auth.resetPasswordForEmail.mock.calls[0] ?? [];
    expect(options.redirectTo).toContain('/update-password');
  });
});

describe('mapSupabaseUser metadata narrowing', () => {
  it('ignores non-string display-name metadata instead of passing it through', () => {
    const supa = {
      id: 'u3',
      email: 'x@y.com',
      email_confirmed_at: '2026-01-01T00:00:00Z',
      created_at: '2025-12-01T00:00:00Z',
      user_metadata: { display_name: 42, full_name: { nested: true }, name: 'Real Name' },
    } as unknown as SupabaseAuthUser;
    expect(mapSupabaseUser(supa).displayName).toBe('Real Name');
  });
});

describe('resolveSession tier validation', () => {
  // Builds the minimal from/select/eq/maybeSingle chain the tier loader uses.
  function clientWithTierRow(row: { tier: unknown } | null) {
    const maybeSingle = vi.fn().mockResolvedValue({ data: row, error: null });
    const upsert = vi.fn().mockResolvedValue({ error: null });
    const chain = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      maybeSingle,
      upsert,
    };
    const from = vi.fn().mockReturnValue(chain);
    const client = {
      auth,
      from,
    } as unknown as import('@supabase/supabase-js').SupabaseClient;
    return { client, from, upsert };
  }

  const verifiedSession = {
    user: {
      id: 'u1',
      email: 'a@b.com',
      email_confirmed_at: '2026-01-01T00:00:00Z',
      created_at: '2025-12-01T00:00:00Z',
      user_metadata: {},
    },
  } as unknown as import('@supabase/supabase-js').Session;

  it('returns a valid stored tier', async () => {
    const { resolveSession } = await import('./authApi.js');
    const { client } = clientWithTierRow({ tier: 'premium' });
    const resolved = await resolveSession(client, verifiedSession);
    expect(resolved.tier).toBe('premium');
  });

  it('falls back to free when the stored tier is malformed', async () => {
    const { resolveSession } = await import('./authApi.js');
    const { client } = clientWithTierRow({ tier: 'enterprise-deluxe' });
    const resolved = await resolveSession(client, verifiedSession);
    expect(resolved.tier).toBe('free');
  });

  it('keeps profile fallback but does not attempt a browser subscription insert', async () => {
    const { resolveSession } = await import('./authApi.js');
    const { client, from, upsert } = clientWithTierRow(null);

    const resolved = await resolveSession(client, verifiedSession);

    expect(resolved.tier).toBe('free');
    expect(from.mock.calls.map(([table]) => table)).toEqual(['users', 'subscriptions']);
    expect(upsert).toHaveBeenCalledTimes(1);
    expect(upsert).toHaveBeenCalledWith(
      {
        id: 'u1',
        email: 'a@b.com',
        display_name: null,
        email_verified: true,
      },
      { onConflict: 'id', ignoreDuplicates: true },
    );
  });
});
