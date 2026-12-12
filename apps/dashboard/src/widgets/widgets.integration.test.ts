/// <reference types="node" />
/**
 * Widget CRUD integration test (WP-07) against the real (test) Supabase project.
 *
 * Exercises the data-access helpers in `@announceit/api-client` end-to-end with
 * an authenticated anon session, proving RLS lets an owner create / read / rename
 * / clone / delete their own widgets. Provisions a throwaway, email-confirmed
 * user via the admin API (matching the WP-06 pattern, since GoTrue rejects
 * non-deliverable domains on public sign-up) and cleans it up afterwards.
 *
 * Skips automatically when the Supabase env is absent so offline runs stay green.
 * Run with `npm run verify:auth` (this config includes all *.integration.test.ts).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  cloneWidget,
  countOwnedWidgets,
  createWidget,
  getWidget,
  listWidgets,
  renameWidget,
  updateWidgetConfig,
} from '@announceit/api-client';

const url = process.env.SUPABASE_URL;
const anonKey = process.env.SUPABASE_ANON_KEY;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

const hasEnv = Boolean(url && anonKey && serviceKey);
const run = describe.skipIf(!hasEnv);

run('Widget CRUD via Supabase (RLS-enforced)', () => {
  let admin: SupabaseClient;
  let anon: SupabaseClient;
  let userId: string;

  const email = `wp07.widgets.${Date.now()}.${crypto.randomUUID().slice(0, 8)}@example.test`;
  const password = 'Sup3r-Secret-Pw!';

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

    // The clone scenario needs two active widgets. Quota tests exercise Free.
    const subscription = await admin
      .from('subscriptions')
      .update({ tier: 'standard', status: 'active' })
      .eq('user_id', userId);
    expect(subscription.error).toBeNull();

    // Authenticate the anon client so auth.uid() == userId for RLS checks.
    const signIn = await anon.auth.signInWithPassword({ email, password });
    expect(signIn.error).toBeNull();
  });

  afterAll(async () => {
    if (userId) await admin.auth.admin.deleteUser(userId);
  });

  it('creates, reads, renames, clones, and deletes a widget', async () => {
    expect(await countOwnedWidgets(anon, userId)).toBe(0);

    const created = await createWidget(anon, { ownerId: userId, name: 'Integration feed' });
    expect(created.name).toBe('Integration feed');
    expect(created.config.themeId).toBe('default');

    const fetched = await getWidget(anon, created.id);
    expect(fetched?.id).toBe(created.id);

    const renamed = await renameWidget(anon, created.id, 'Renamed feed');
    expect(renamed.name).toBe('Renamed feed');

    const clone = await cloneWidget(anon, created.id, userId);
    expect(clone.name).toBe('Copy of Renamed feed');
    expect(await countOwnedWidgets(anon, userId)).toBe(2);

    const all = await listWidgets(anon);
    expect(all.map((w) => w.id)).toEqual(expect.arrayContaining([created.id, clone.id]));

    // Browser hard delete is retired (migration 0009): the anon client has no
    // DELETE privilege and no delete policy, so rows must survive — deletion is
    // the API worker's soft-delete tombstone, which preserves usage/billing
    // history. Cleanup therefore uses the service role (operator privileges).
    await anon.from('widgets').delete().eq('id', created.id);
    expect(await countOwnedWidgets(anon, userId)).toBe(2);

    await admin.from('widgets').delete().eq('id', created.id);
    await admin.from('widgets').delete().eq('id', clone.id);
    expect(await countOwnedWidgets(anon, userId)).toBe(0);
  });

  it('merges a stale settings-style save with an upstream designer write instead of losing it', async () => {
    const created = await createWidget(anon, { ownerId: userId, name: 'Config race feed' });
    try {
      const base = created.config;
      const upstream = {
        ...base,
        themeId: 'midnight',
        tokens: { accentColor: '#123456' },
      };
      const upstreamWrite = await anon
        .from('widgets')
        .update({ config: upstream, updated_at: new Date().toISOString() })
        .eq('id', created.id);
      expect(upstreamWrite.error).toBeNull();

      const patch = { maxItems: 5, restrictedMessage: 'Paused' };
      const saved = await updateWidgetConfig(anon, created.id, patch, base);
      expect(saved.config).toEqual({ ...upstream, maxItems: 5, restrictedMessage: 'Paused' });
    } finally {
      await admin.from('widgets').delete().eq('id', created.id);
    }
  });
});
