/** PostgREST contract tests for collaboration widget reads. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Env } from './env.js';
import { createSupabaseCollaboratorStore } from './collaboratorsStore.js';

const env = {
  SUPABASE_URL: 'https://supabase.test',
  SUPABASE_ANON_KEY: 'anon-key',
  SUPABASE_SERVICE_ROLE_KEY: 'service-key',
  STRIPE_SECRET_KEY: 'stripe-key',
  ALLOWED_ORIGINS: 'http://localhost:5173',
  PAYG_CENTS_PER_VIEW: '0.05',
  ALLOW_DEV_AUTH: 'false',
} satisfies Env;

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('createSupabaseCollaboratorStore.getWidget', () => {
  it('selects deleted_at so handlers can reject tombstone mutations', async () => {
    const calls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string | URL) => {
        calls.push(String(url));
        return {
          ok: true,
          status: 200,
          json: async () => [
            {
              id: 'w1',
              owner_id: 'u1',
              name: 'Updates',
              deleted_at: '2026-03-01T00:00:00.000Z',
            },
          ],
        } as Response;
      }),
    );

    const store = createSupabaseCollaboratorStore(env);
    await expect(store.getWidget('w1')).resolves.toEqual({
      id: 'w1',
      ownerId: 'u1',
      name: 'Updates',
      deletedAt: '2026-03-01T00:00:00.000Z',
    });
    expect(calls[0]).toContain('select=id,owner_id,name,deleted_at');
  });
});
