/// <reference types="node" />
/**
 * Integration coverage for the private SECURITY DEFINER RLS helpers.
 *
 * The helpers are required for policy evaluation but are not customer API
 * endpoints. This suite proves two sides of that contract against the live dev
 * project: direct public RPC calls are unavailable, while the same functions
 * still execute inside ordinary RLS policies for owners, accepted editors, and
 * admins.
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

run('private SECURITY DEFINER RLS helpers', () => {
  let admin: SupabaseClient;
  let victim: TestUser;
  let attacker: TestUser;
  let victimWidgetId: string | null = null;
  let attackerWidgetId: string | null = null;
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

  async function createWidget(
    client: SupabaseClient,
    ownerId: string,
    name: string,
  ): Promise<string> {
    const created = await client
      .from('widgets')
      .insert({ owner_id: ownerId, type: 'announcement', name, config: {} })
      .select('id')
      .single();
    expect(created.error).toBeNull();
    return created.data?.id as string;
  }

  beforeAll(async () => {
    admin = createClient(url as string, serviceKey as string, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    victim = await createUser('victim');
    attacker = await createUser('attacker');

    victimWidgetId = await createWidget(victim.client, victim.id, 'RLS helper victim widget');
    attackerWidgetId = await createWidget(
      attacker.client,
      attacker.id,
      'RLS helper attacker widget',
    );

    // Victim is deliberately an admin so admin-only policy visibility proves
    // private.is_admin still executes during ordinary table reads.
    const makeAdmin = await admin.from('users').update({ is_admin: true }).eq('id', victim.id);
    expect(makeAdmin.error).toBeNull();
  });

  afterAll(async () => {
    const widgetIds = [victimWidgetId, attackerWidgetId].filter(Boolean) as string[];
    if (widgetIds.length > 0) await admin.from('widgets').delete().in('id', widgetIds);
    if (victim) await admin.auth.admin.deleteUser(victim.id);
    if (attacker) await admin.auth.admin.deleteUser(attacker.id);
  });

  it('does not expose the helper functions as public RPC endpoints', async () => {
    const probes = [
      { fn: 'widget_role_of', args: { p_widget_id: victimWidgetId, p_user_id: victim.id } },
      {
        fn: 'has_widget_capability',
        args: {
          p_widget_id: victimWidgetId,
          p_user_id: victim.id,
          p_min_roles: ['owner'],
        },
      },
      { fn: 'is_admin', args: { p_user_id: victim.id } },
    ];

    for (const probe of probes) {
      const ownProbe = await victim.client.rpc(probe.fn, probe.args);
      expect(ownProbe.error, `${probe.fn} should not be caller-visible`).not.toBeNull();
      expect(ownProbe.data).toBeNull();

      const crossProbe = await attacker.client.rpc(probe.fn, probe.args);
      expect(crossProbe.error, `${probe.fn} should not be attacker-visible`).not.toBeNull();
      expect(crossProbe.data).toBeNull();
    }
  });

  it('preserves owner, collaborator, and admin table access through RLS policies', async () => {
    // Owner visibility still works: the policy's private.widget_role_of call
    // must be executable by the querying authenticated role.
    const ownRead = await victim.client
      .from('widgets')
      .select('id')
      .eq('id', victimWidgetId)
      .maybeSingle();
    expect(ownRead.error).toBeNull();
    expect(ownRead.data?.id).toBe(victimWidgetId);

    // Before membership, the attacker cannot see the victim's widget.
    const hidden = await attacker.client
      .from('widgets')
      .select('id')
      .eq('id', victimWidgetId)
      .maybeSingle();
    expect(hidden.error).toBeNull();
    expect(hidden.data).toBeNull();

    // Once accepted as an editor, the attacker can exercise the update policy
    // backed by private.has_widget_capability.
    const membership = await admin.from('widget_collaborators').insert({
      widget_id: victimWidgetId,
      user_id: attacker.id,
      role: 'editor',
      accepted: true,
      accepted_at: new Date().toISOString(),
    });
    expect(membership.error).toBeNull();

    const editorUpdate = await attacker.client
      .from('widgets')
      .update({ name: 'RLS helper victim widget updated' })
      .eq('id', victimWidgetId)
      .select('id');
    expect(editorUpdate.error).toBeNull();
    expect(editorUpdate.data).toHaveLength(1);

    // Victim is an admin but neither owner nor collaborator on the attacker's
    // widget; reading it proves private.is_admin still executes in the policy.
    const adminRead = await victim.client
      .from('widgets')
      .select('id')
      .eq('id', attackerWidgetId)
      .maybeSingle();
    expect(adminRead.error).toBeNull();
    expect(adminRead.data?.id).toBe(attackerWidgetId);
  });
});
