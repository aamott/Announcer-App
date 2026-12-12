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
const {
  mapSupabaseUser,
  resolveSession,
  signUpWithPassword,
  signInWithPassword,
  requestPasswordReset,
} = await import('./authApi.js');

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

describe('resolveSession', () => {
  function clientWithProfile(
    profile: { subscription: { tier: unknown } | null } | null,
    error: Error | null = null,
  ) {
    const maybeSingle = vi.fn(() => ({
      overrideTypes: () => Promise.resolve({ data: profile, error }),
    }));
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
    return { client, from, maybeSingle, upsert };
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

  it('resolves a provisioned account in one read', async () => {
    const { client, from, maybeSingle, upsert } = clientWithProfile({
      subscription: { tier: 'premium' },
    });
    const resolved = await resolveSession(client, verifiedSession);
    expect(resolved.tier).toBe('premium');
    expect(from.mock.calls).toEqual([['users']]);
    expect(maybeSingle).toHaveBeenCalledOnce();
    expect(upsert).not.toHaveBeenCalled();
  });

  it.each([null, { tier: 'unknown-tier' }])(
    'uses free for an existing profile with subscription %j',
    async (subscription) => {
      const { client, upsert } = clientWithProfile({ subscription });
      const resolved = await resolveSession(client, verifiedSession);
      expect(resolved.tier).toBe('free');
      expect(upsert).not.toHaveBeenCalled();
    },
  );

  it('uses free and avoids profile writes if the read fails', async () => {
    const { client, upsert } = clientWithProfile(null, new Error('Unavailable'));
    const resolved = await resolveSession(client, verifiedSession);
    expect(resolved.tier).toBe('free');
    expect(upsert).not.toHaveBeenCalled();
  });

  it('repairs a missing profile with a conflict-safe insert', async () => {
    const { client, from, upsert } = clientWithProfile(null);

    const resolved = await resolveSession(client, verifiedSession);

    expect(resolved.tier).toBe('free');
    expect(from.mock.calls).toEqual([['users'], ['users']]);
    expect(upsert).toHaveBeenCalledOnce();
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

  it('skips data requests for an unverified session', async () => {
    const { client, from } = clientWithProfile(null);
    const user = { ...verifiedSession.user };
    delete user.email_confirmed_at;
    const resolved = await resolveSession(client, { ...verifiedSession, user });
    expect(resolved.emailVerified).toBe(false);
    expect(resolved.tier).toBe('free');
    expect(from).not.toHaveBeenCalled();
  });
});
