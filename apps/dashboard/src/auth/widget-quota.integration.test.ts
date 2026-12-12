/// <reference types="node" />
/**
 * Widget tier-quota integration test (real Supabase, test project).
 *
 * Proves the database-level `enforce_widget_quota` trigger (migration
 * `enforce_tier_quotas`) enforces the free-tier cap of 1 widget on the
 * DELIBERATE direct browser/PostgREST widget-creation path — the write path
 * the API worker never sees (plans/features/database.md browser write surface
 * invariant), which is why enforcement lives in the database.
 *
 * Provisions a throwaway, email-confirmed user per run (matching the WP-06/07
 * pattern); fresh accounts are always free tier. Exercises:
 *   1. Boundary: exactly 1 widget (the free cap) inserts successfully.
 *   2. The 2nd insert is rejected with the stable `tier_limit_exceeded` marker.
 *   3. Race safety: parallel over-cap inserts cannot push the owner past the
 *      cap (the per-owner advisory lock serializes the count-then-insert).
 *
 * Skips automatically when the Supabase env is absent so offline runs stay
 * green (mirrors the auth/content integration pattern). Run with
 * `npm run verify:auth`.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = process.env.SUPABASE_URL;
const anonKey = process.env.SUPABASE_ANON_KEY;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

const hasEnv = Boolean(url && anonKey && serviceKey);
const run = describe.skipIf(!hasEnv);

/** Free-tier owned-widget cap (TIER_LIMITS.free.maxWidgets; spec: plans/features/billing.md). */
const FREE_WIDGET_LIMIT = 1;

run('Widget tier quota via direct PostgREST inserts (DB trigger-enforced)', () => {
  let admin: SupabaseClient;
  let anon: SupabaseClient;
  let userId: string;

  const email = `quota.widget.${Date.now()}.${Math.random().toString(16).slice(2, 8)}@example.test`;
  const password = 'Sup3r-Secret-Pw!';

  /** Counts the owner's live (non-tombstoned) widgets via the service role. */
  async function countLiveWidgets(): Promise<number> {
    const { count, error } = await admin
      .from('widgets')
      .select('id', { count: 'exact', head: true })
      .eq('owner_id', userId)
      .is('deleted_at', null);
    expect(error).toBeNull();
    return count ?? 0;
  }

  /** Direct browser-path widget INSERT, exactly as the dashboard performs it. */
  function insertWidget(name: string) {
    return anon
      .from('widgets')
      .insert({ owner_id: userId, type: 'announcement', name })
      .select('id')
      .single();
  }

  beforeAll(async () => {
    admin = createClient(url as string, serviceKey as string, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    anon = createClient(url as string, anonKey as string, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });
    expect(error).toBeNull();
    userId = data.user?.id as string;
    const signIn = await anon.auth.signInWithPassword({ email, password });
    expect(signIn.error).toBeNull();

    // Fresh accounts are provisioned on the free tier by the signup trigger.
    const sub = await admin.from('subscriptions').select('tier').eq('user_id', userId).single();
    expect(sub.data?.tier).toBe('free');
  });

  afterAll(async () => {
    // Browser widget hard-delete is retired; cleanup uses the service role.
    // (Deleting the auth user would cascade as well, but explicit widget
    // cleanup keeps repeated runs free of debris even if cascades change.)
    if (userId) await admin.from('widgets').delete().eq('owner_id', userId);
    if (userId) await admin.auth.admin.deleteUser(userId);
  });

  it('allows inserts up to the free-tier boundary of exactly 1 widget', async () => {
    for (let i = 1; i <= FREE_WIDGET_LIMIT; i += 1) {
      const { error } = await insertWidget(`Quota boundary widget ${i}`);
      expect(error).toBeNull();
    }
    expect(await countLiveWidgets()).toBe(FREE_WIDGET_LIMIT);
  });

  it('rejects the insert beyond the cap with the tier_limit_exceeded marker', async () => {
    const { error } = await insertWidget('Quota over-cap widget');
    expect(error).not.toBeNull();
    expect(error?.message).toContain('tier_limit_exceeded');
    expect(await countLiveWidgets()).toBe(FREE_WIDGET_LIMIT);
  });

  it('never exceeds the cap under concurrent inserts (advisory-lock race safety)', async () => {
    // Several parallel over-cap inserts: without the per-owner advisory lock a
    // count-then-insert race could let more than one through.
    const attempts = await Promise.allSettled(
      Array.from({ length: 4 }, (_, i) => insertWidget(`Quota race widget ${i + 1}`)),
    );

    // supabase-js resolves with `{ data, error }` rather than rejecting, so a
    // fulfilled attempt must still carry the trigger's rejection error. Every
    // over-cap attempt is rejected, and the owner still has exactly the capped
    // number of live widgets no matter how the race resolved.
    for (const attempt of attempts) {
      expect(attempt.status).toBe('fulfilled');
      if (attempt.status === 'fulfilled') {
        expect(attempt.value.error?.message ?? '').toContain('tier_limit_exceeded');
      }
    }
    expect(await countLiveWidgets()).toBe(FREE_WIDGET_LIMIT);
  });

  it('retains standard entitlement while past_due but loses it when canceled', async () => {
    // past_due is the deliberate Stripe dunning grace window: the user may
    // create the third widget because standard allows five.
    let update = await admin
      .from('subscriptions')
      .update({ tier: 'standard', status: 'past_due' })
      .eq('user_id', userId);
    expect(update.error).toBeNull();
    const pastDueInsert = await insertWidget('Quota past-due entitlement widget');
    expect(pastDueInsert.error).toBeNull();
    expect(await countLiveWidgets()).toBe(FREE_WIDGET_LIMIT + 1);

    // Once canceled, the mirrored standard tier no longer grants capacity;
    // the effective free entitlement is already over capacity at two live widgets.
    update = await admin.from('subscriptions').update({ status: 'canceled' }).eq('user_id', userId);
    expect(update.error).toBeNull();
    const canceledInsert = await insertWidget('Quota canceled over-cap widget');
    expect(canceledInsert.error?.message ?? '').toContain('tier_limit_exceeded');
    expect(await countLiveWidgets()).toBe(FREE_WIDGET_LIMIT + 1);
  });
});
