/// <reference types="node" />
/**
 * Integration coverage for the auth-bound RLS helper functions.
 *
 * The helpers are SECURITY DEFINER and intentionally remain callable so RLS
 * policies can invoke them. This test proves the exposed RPC shape cannot be
 * used for cross-user enumeration: even when the victim really owns the widget
 * or is an admin, another user's RPC call receives null/false. It also proves
 * the same functions still return correct caller-local facts and that ordinary
 * widget SELECT policies continue to work.
 *
 * Requires the live dev Supabase project. Skips when env is absent.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = process.env.SUPABASE_URL;
const anonKey = process.env.SUPABASE_ANON_KEY;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

const hasEnv = Boolean(url && anonKey && serviceKey);
const run = describe.skipIf(!hasEnv);

interface TestUser {
  readonly client: SupabaseClient;
  readonly id: string;
  readonly email: string;
}

run('auth-bound SECURITY DEFINER RLS helpers', () => {
  let admin: SupabaseClient;
  let victim: TestUser;
  let attacker: TestUser;
  let widgetId: string | null = null;
  const password = 'Sup3r-Secret-Pw!';

  async function createUser(label: string): Promise<TestUser> {
    const email = `rls-helper.${label}.${Date.now()}.${Math.random()
      .toString(16)
      .slice(2, 8)}@example.test`;
    const created = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });
    expect(created.error).toBeNull();
    const id = created.data.user?.id as string;
    const client = createClient(url as string, anonKey as string, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const signIn = await client.auth.signInWithPassword({ email, password });
    expect(signIn.error).toBeNull();
    return { client, id, email };
  }

  beforeAll(async () => {
    admin = createClient(url as string, serviceKey as string, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    victim = await createUser('victim');
    attacker = await createUser('attacker');

    // Make the victim genuinely privileged for the negative-control RPCs:
    // they own a widget and carry is_admin=true. If binding regresses, the
    // attacker's cross-user probes can observe both facts.
    const widget = await victim.client
      .from('widgets')
      .insert({ owner_id: victim.id, type: 'announcement', name: 'RLS helper probe', config: {} })
      .select('id')
      .single();
    expect(widget.error).toBeNull();
    widgetId = widget.data?.id as string;

    const makeAdmin = await admin.from('users').update({ is_admin: true }).eq('id', victim.id);
    expect(makeAdmin.error).toBeNull();
  });

  afterAll(async () => {
    if (widgetId) await admin.from('widgets').delete().eq('id', widgetId);
    if (victim) await admin.auth.admin.deleteUser(victim.id);
    if (attacker) await admin.auth.admin.deleteUser(attacker.id);
  });

  it('returns correct facts for the authenticated caller and preserves widget policy reads', async () => {
    const ownRole = await victim.client.rpc('widget_role_of', {
      p_widget_id: widgetId,
      p_user_id: victim.id,
    });
    expect(ownRole.error).toBeNull();
    expect(ownRole.data).toBe('owner');

    const ownAdmin = await victim.client.rpc('is_admin', { p_user_id: victim.id });
    expect(ownAdmin.error).toBeNull();
    expect(ownAdmin.data).toBe(true);

    // The helpers remain executable for RLS policy evaluation: the owner can
    // still read their own widget through the normal table policy.
    const readable = await victim.client
      .from('widgets')
      .select('id')
      .eq('id', widgetId)
      .maybeSingle();
    expect(readable.error).toBeNull();
    expect(readable.data?.id).toBe(widgetId);
  });

  it('returns null/false for cross-user probes even when the victim facts are true', async () => {
    const crossRole = await attacker.client.rpc('widget_role_of', {
      p_widget_id: widgetId,
      p_user_id: victim.id,
    });
    expect(crossRole.error).toBeNull();
    expect(crossRole.data).toBeNull();

    const crossCapability = await attacker.client.rpc('has_widget_capability', {
      p_widget_id: widgetId,
      p_user_id: victim.id,
      p_min_roles: ['owner'],
    });
    expect(crossCapability.error).toBeNull();
    expect(crossCapability.data).toBe(false);

    const crossAdmin = await attacker.client.rpc('is_admin', { p_user_id: victim.id });
    expect(crossAdmin.error).toBeNull();
    expect(crossAdmin.data).toBe(false);

    // The attacker has no membership, so the ordinary table policy still
    // exposes no widget row even though the RPC helpers remain callable.
    const hidden = await attacker.client
      .from('widgets')
      .select('id')
      .eq('id', widgetId)
      .maybeSingle();
    expect(hidden.error).toBeNull();
    expect(hidden.data).toBeNull();
  });
});
