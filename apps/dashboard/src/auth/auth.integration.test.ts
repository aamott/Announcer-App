/// <reference types="node" />
/**
 * Auth critical-path integration test (real Supabase, test project).
 *
 * Exercises the WP-06 critical path end-to-end against the live test project:
 *   1. Provision an unverified email/password account.
 *   2. Verify the DB trigger created a profile + default free subscription.
 *   3. Confirm the account is UNVERIFIED before email verification.
 *   4. Verify the email and confirm the mirrored `users.email_verified` flag is
 *      synced by the trigger.
 *   5. Sign in (the real anon login path) and resolve a verified session mapped
 *      to the domain model via `resolveSession`.
 *
 * NOTE: step 1 uses the admin API rather than the public `auth.signUp` endpoint
 * because this test project's GoTrue rejects throwaway/non-deliverable email
 * domains on public sign-up (the repo's seed-test-data.mjs provisions the same
 * way). The public sign-up wrapper itself is covered by `authApi.test.ts`. Steps
 * 4–5 use the real verification + login paths.
 *
 * Creates and cleans up a unique throwaway user per run. Skips automatically when
 * the Supabase env is absent so offline runs stay green (mirrors the billing
 * integration pattern). Run with `npm run verify:auth`.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { mapSupabaseUser, resolveSession } from './authApi.js';

const url = process.env.SUPABASE_URL;
const anonKey = process.env.SUPABASE_ANON_KEY;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

const hasEnv = Boolean(url && anonKey && serviceKey);
const run = describe.skipIf(!hasEnv);

run('Auth signup -> verify -> login (Supabase test project)', () => {
  let admin: SupabaseClient;
  let anon: SupabaseClient;
  let userId: string;

  const email = `wp06.auth.${Date.now()}.${crypto.randomUUID().slice(0, 8)}@example.test`;
  const password = 'Sup3r-Secret-Pw!';

  beforeAll(() => {
    admin = createClient(url as string, serviceKey as string, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    anon = createClient(url as string, anonKey as string, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
  });

  afterAll(async () => {
    // Cascade-deletes public.users + subscriptions via FK on delete cascade.
    if (userId) await admin.auth.admin.deleteUser(userId);
  });

  it('signs up and auto-provisions an unverified profile + free subscription', async () => {
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: false,
    });
    expect(error).toBeNull();
    expect(data.user?.id).toBeTruthy();
    userId = data.user?.id as string;

    // Trigger-provisioned profile row (service role bypasses RLS).
    const profile = await admin
      .from('users')
      .select('id, email, email_verified')
      .eq('id', userId)
      .single();
    expect(profile.error).toBeNull();
    expect(profile.data?.email).toBe(email);
    expect(profile.data?.email_verified).toBe(false);

    // Default free subscription row.
    const sub = await admin
      .from('subscriptions')
      .select('tier, status')
      .eq('user_id', userId)
      .single();
    expect(sub.error).toBeNull();
    expect(sub.data?.tier).toBe('free');

    // The auth account is not yet email-verified.
    const fetched = await admin.auth.admin.getUserById(userId);
    expect(fetched.data.user?.email_confirmed_at ?? null).toBeNull();
  });

  it('verifies the email and syncs the mirrored verification flag', async () => {
    const updated = await admin.auth.admin.updateUserById(userId, { email_confirm: true });
    expect(updated.error).toBeNull();
    expect(updated.data.user?.email_confirmed_at).toBeTruthy();

    // The on-confirm trigger keeps public.users.email_verified in sync.
    const profile = await admin.from('users').select('email_verified').eq('id', userId).single();
    expect(profile.data?.email_verified).toBe(true);
  });

  it('logs in and resolves the stored tier for a verified account', async () => {
    const subscription = await admin
      .from('subscriptions')
      .update({ tier: 'standard' })
      .eq('user_id', userId);
    expect(subscription.error).toBeNull();

    const { data, error } = await anon.auth.signInWithPassword({ email, password });
    expect(error).toBeNull();
    expect(data.session).toBeTruthy();

    const mapped = mapSupabaseUser(data.user!);
    expect(mapped.email).toBe(email);
    expect(mapped.emailVerified).toBe(true);

    const resolved = await resolveSession(anon, data.session!);
    expect(resolved.emailVerified).toBe(true);
    expect(resolved.tier).toBe('standard');
    expect(resolved.user.id).toBe(userId);
  });

  it('repairs a missing profile under the signed-in account’s permissions', async () => {
    const removed = await admin.from('users').delete().eq('id', userId);
    expect(removed.error).toBeNull();

    const { data, error } = await anon.auth.getSession();
    expect(error).toBeNull();
    expect(data.session).toBeTruthy();
    const resolved = await resolveSession(anon, data.session!);

    const profile = await anon.from('users').select('id').eq('id', userId).single();
    expect(profile.error).toBeNull();
    expect(profile.data?.id).toBe(userId);
    expect(resolved.emailVerified).toBe(true);
    expect(resolved.tier).toBe('free');
  });
});
