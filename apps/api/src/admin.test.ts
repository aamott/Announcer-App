/**
 * Unit tests for the admin lookup handler (WP-13).
 *
 * These tests mock the Supabase REST API to verify that:
 * 1. `requireAdmin` correctly gates non-admin users
 * 2. `lookupAdmin` queries all three entity types and maps results
 * 3. Short queries are rejected
 */
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { requireAdmin, lookupAdmin, AdminError } from './admin.js';
import type { Env } from './env.js';

function fakeEnv(overrides: Partial<Env> = {}): Env {
  return {
    SUPABASE_URL: 'https://fake.supabase.co',
    SUPABASE_ANON_KEY: 'anon-key',
    SUPABASE_SERVICE_ROLE_KEY: 'service-role-key',
    STRIPE_SECRET_KEY: 'sk_test',
    ALLOWED_ORIGINS: 'http://localhost:5174',
    ALLOW_DEV_AUTH: 'false',
    ...overrides,
  };
}

const ADMIN_USER_ID = '00000000-0000-0000-0000-000000000001';
const NON_ADMIN_USER_ID = '00000000-0000-0000-0000-000000000002';

type FetchInput = string | URL | Request;

function requestUrl(input: FetchInput): string {
  if (typeof input === 'string') return input;
  if (input instanceof URL) return input.toString();
  return input.url;
}

function mockFetch(handler: (url: string) => unknown) {
  return vi.fn(async (input: FetchInput) => {
    const url = requestUrl(input);
    const body = handler(url);
    return new Response(JSON.stringify(body), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  });
}

describe('requireAdmin', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('passes when user is admin', async () => {
    vi.stubGlobal(
      'fetch',
      mockFetch((url) => {
        if (url.includes('users?id=eq.')) return [{ is_admin: true }];
        return [];
      }),
    );
    await expect(requireAdmin(fakeEnv(), ADMIN_USER_ID)).resolves.toBeUndefined();
  });

  it('throws 403 for non-admin user', async () => {
    vi.stubGlobal(
      'fetch',
      mockFetch((url) => {
        if (url.includes('users?id=eq.')) return [{ is_admin: false }];
        return [];
      }),
    );
    await expect(requireAdmin(fakeEnv(), NON_ADMIN_USER_ID)).rejects.toThrow(AdminError);
    try {
      await requireAdmin(fakeEnv(), NON_ADMIN_USER_ID);
    } catch (err) {
      expect(err).toBeInstanceOf(AdminError);
      expect((err as AdminError).status).toBe(403);
    }
  });

  it('throws 403 when user not found', async () => {
    vi.stubGlobal(
      'fetch',
      mockFetch(() => []),
    );
    await expect(requireAdmin(fakeEnv(), NON_ADMIN_USER_ID)).rejects.toThrow(AdminError);
  });
});

describe('lookupAdmin', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('rejects queries shorter than 2 characters', async () => {
    await expect(lookupAdmin(fakeEnv(), ADMIN_USER_ID, 'a')).rejects.toThrow(AdminError);
    try {
      await lookupAdmin(fakeEnv(), ADMIN_USER_ID, 'a');
    } catch (err) {
      expect((err as AdminError).status).toBe(400);
    }
  });

  it('rejects queries longer than 200 characters before hitting PostgREST', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    await expect(lookupAdmin(fakeEnv(), ADMIN_USER_ID, 'x'.repeat(201))).rejects.toThrow(
      AdminError,
    );
    try {
      await lookupAdmin(fakeEnv(), ADMIN_USER_ID, 'x'.repeat(201));
    } catch (err) {
      expect((err as AdminError).status).toBe(400);
      expect((err as AdminError).message).toBe('Search query must be 200 characters or fewer.');
    }
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('quotes ilike input and preserves asterisks instead of silently dropping them', async () => {
    const urls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: FetchInput) => {
        const url = requestUrl(input);
        urls.push(url);
        const isAdminCheck = url.includes('users?id=eq.') && url.includes('select=is_admin');
        return new Response(JSON.stringify(isAdminCheck ? [{ is_admin: true }] : []), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }),
    );

    await lookupAdmin(fakeEnv(), ADMIN_USER_ID, 'a*b%');

    const userSearchUrl = urls.find((url) => url.includes('users?or='));
    const encodedPattern = userSearchUrl?.match(/email\.ilike\.([^,&]+)/)?.[1];
    expect(encodedPattern).toBeDefined();
    // `*` remains searchable (as PostgREST's wildcard), while `%` is escaped
    // through both the SQL LIKE and PostgREST quoted-value layers.
    expect(decodeURIComponent(encodedPattern ?? '')).toBe(String.raw`"*a*b\\%*"`);
  });

  it('returns mapped results across all entity types', async () => {
    vi.stubGlobal(
      'fetch',
      mockFetch((url) => {
        // Admin check
        if (url.includes('users?id=eq.') && url.includes('select=is_admin')) {
          return [{ is_admin: true }];
        }
        // User search
        if (
          url.includes('users?or=') ||
          (url.includes('users?id=eq.') && url.includes('display_name'))
        ) {
          return [
            {
              id: 'u1',
              email: 'test@example.com',
              display_name: 'Test User',
              email_verified: true,
              is_admin: false,
              created_at: '2025-01-01T00:00:00Z',
            },
          ];
        }
        // Widget search
        if (url.includes('widgets?')) {
          return [
            {
              id: 'w1',
              owner_id: 'u1',
              type: 'announcement',
              name: 'Test Widget',
              created_at: '2025-01-01T00:00:00Z',
              updated_at: '2025-06-01T00:00:00Z',
            },
          ];
        }
        // Subscription search
        if (url.includes('subscriptions?')) {
          return [
            {
              id: 's1',
              user_id: 'u1',
              tier: 'free',
              status: 'active',
              stripe_subscription_id: null,
              stripe_customer_id: null,
              payg_enabled: false,
              spending_cap_cents: null,
              current_period_end: '2025-07-01T00:00:00Z',
            },
          ];
        }
        // Related user lookup
        if (url.includes('users?id=in.')) {
          return [
            {
              id: 'u1',
              email: 'test@example.com',
              display_name: 'Test User',
              email_verified: true,
              is_admin: false,
              created_at: '2025-01-01T00:00:00Z',
            },
          ];
        }
        return [];
      }),
    );

    const response = await lookupAdmin(fakeEnv(), ADMIN_USER_ID, 'test');
    expect(response.query).toBe('test');
    expect(response.results.length).toBeGreaterThanOrEqual(1);

    const user = response.results.find((r) => r.kind === 'user');
    expect(user).toBeDefined();
    expect(user?.kind).toBe('user');
    if (user?.kind === 'user') {
      expect(user.email).toBe('test@example.com');
    }

    const widget = response.results.find((r) => r.kind === 'widget');
    expect(widget).toBeDefined();
    if (widget?.kind === 'widget') {
      expect(widget.name).toBe('Test Widget');
      expect(widget.ownerEmail).toBe('test@example.com');
    }

    const sub = response.results.find((r) => r.kind === 'subscription');
    expect(sub).toBeDefined();
    if (sub?.kind === 'subscription') {
      expect(sub.tier).toBe('free');
      expect(sub.userEmail).toBe('test@example.com');
    }
  });

  it('rejects non-admin users', async () => {
    vi.stubGlobal(
      'fetch',
      mockFetch((url) => {
        if (url.includes('users?id=eq.') && url.includes('select=is_admin')) {
          return [{ is_admin: false }];
        }
        return [];
      }),
    );
    await expect(lookupAdmin(fakeEnv(), NON_ADMIN_USER_ID, 'test')).rejects.toThrow(AdminError);
  });
});
