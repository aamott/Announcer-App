/**
 * Live ownership-transfer integration tests (hosted Supabase, disposable data).
 *
 * These tests are the end-to-end contract for the atomic transfer RPC: browser
 * roles cannot invoke it, the worker can, recipient-tier quotas are enforced in
 * the same transaction, validation failures leave no partial ownership state,
 * and concurrent duplicate transfers cannot write duplicate audit/ownership
 * outcomes. Every fixture uses disposable auth users and widgets; no seeded
 * account, subscription, or widget is mutated. Skips when unconfigured.
 */
import { describe, expect, it } from 'vitest';
import worker from './index.js';
import type { Env } from './env.js';

const supabaseUrl = process.env.SUPABASE_URL ?? '';
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
const anonKey = process.env.SUPABASE_ANON_KEY ?? '';
const ready = Boolean(supabaseUrl && serviceKey && anonKey);
const run = describe.skipIf(!ready);

const env: Env = {
  SUPABASE_URL: supabaseUrl,
  SUPABASE_ANON_KEY: anonKey,
  SUPABASE_SERVICE_ROLE_KEY: serviceKey,
  STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY ?? '',
  ALLOWED_ORIGINS: 'http://localhost:5173',
  PAYG_CENTS_PER_VIEW: '0.05',
  ALLOW_DEV_AUTH: 'true',
  // RESEND_API_KEY deliberately unset: notification sends no-op in this suite.
};

const serviceHeaders = {
  apikey: serviceKey,
  Authorization: `Bearer ${serviceKey}`,
  'Content-Type': 'application/json',
};

interface TestUser {
  readonly id: string;
  readonly email: string;
  readonly password: string;
}

interface TestWidget {
  readonly id: string;
  readonly ownerId: string;
}

interface CollaboratorRow {
  readonly user_id: string;
  readonly role: string;
  readonly accepted: boolean;
}

interface Fixture {
  readonly owner: TestUser;
  readonly target: TestUser;
  readonly widget: TestWidget;
  readonly users: TestUser[];
  readonly widgets: TestWidget[];
  cleanup(): Promise<void>;
  createWidget(ownerId: string, label: string): Promise<TestWidget>;
  addCollaborator(userId: string, accepted: boolean): Promise<void>;
}

/** Creates a disposable confirmed auth user; profile/subscription triggers provision the rest. */
async function createAuthUser(label: string): Promise<TestUser> {
  const unique = `${Date.now()}.${Math.random().toString(16).slice(2, 10)}`;
  const email = `ownership.${label}.${unique}@example.test`;
  const password = 'Sup3r-Secret-Pw!';
  const res = await fetch(`${supabaseUrl}/auth/v1/admin/users`, {
    method: 'POST',
    headers: serviceHeaders,
    body: JSON.stringify({ email, password, email_confirm: true }),
  });
  if (!res.ok) throw new Error(`createAuthUser failed: ${res.status} ${await res.text()}`);
  const user = (await res.json()) as { id: string };
  return { id: user.id, email, password };
}

/** Deletes an auth user through the admin API (best-effort cleanup). */
async function deleteAuthUser(id: string): Promise<void> {
  await fetch(`${supabaseUrl}/auth/v1/admin/users/${id}`, {
    method: 'DELETE',
    headers: serviceHeaders,
  });
}

/** Updates the subscription mirror entitlement state for a disposable user. */
async function setTier(
  userId: string,
  tier: 'free' | 'standard' | 'premium',
  status: 'active' | 'past_due' | 'canceled' | 'incomplete' = 'active',
): Promise<void> {
  const res = await fetch(`${supabaseUrl}/rest/v1/subscriptions?user_id=eq.${userId}`, {
    method: 'PATCH',
    headers: serviceHeaders,
    body: JSON.stringify({ tier, status }),
  });
  if (!res.ok) throw new Error(`setTier failed: ${res.status} ${await res.text()}`);
}

/** Creates a widget through service-role REST, including the real quota trigger path. */
async function createWidget(ownerId: string, label: string): Promise<TestWidget> {
  const res = await fetch(`${supabaseUrl}/rest/v1/widgets`, {
    method: 'POST',
    headers: { ...serviceHeaders, Prefer: 'return=representation' },
    body: JSON.stringify({
      owner_id: ownerId,
      type: 'announcement',
      name: `ownership-transfer-${label}-${Date.now()}`,
    }),
  });
  if (!res.ok) throw new Error(`createWidget failed: ${res.status} ${await res.text()}`);
  const rows = (await res.json()) as { id: string; owner_id: string }[];
  const row = rows[0];
  if (!row) throw new Error('createWidget returned no row');
  return { id: row.id, ownerId: row.owner_id };
}

/** Builds an owner/target/widget fixture whose target starts as the only accepted member. */
async function createFixture(options: { targetAccepted?: boolean } = {}): Promise<Fixture> {
  const owner = await createAuthUser('owner');
  const target = await createAuthUser('target');
  const users = [owner, target];
  const widgets: TestWidget[] = [];

  try {
    // The source owner needs enough seats to construct multi-member fixtures;
    // the target remains free unless a test explicitly says otherwise.
    await setTier(owner.id, 'standard');
    const widget = await createWidget(owner.id, 'source');
    widgets.push(widget);

    const fixture: Fixture = {
      owner,
      target,
      widget,
      users,
      widgets,
      async cleanup() {
        for (const item of [...widgets].reverse()) {
          await fetch(`${supabaseUrl}/rest/v1/widgets?id=eq.${item.id}`, {
            method: 'DELETE',
            headers: serviceHeaders,
          });
        }
        for (const user of [...users].reverse()) {
          await deleteAuthUser(user.id);
        }
      },
      async createWidget(ownerId, label) {
        const created = await createWidget(ownerId, label);
        widgets.push(created);
        return created;
      },
      async addCollaborator(userId, accepted) {
        const res = await fetch(`${supabaseUrl}/rest/v1/widget_collaborators`, {
          method: 'POST',
          headers: serviceHeaders,
          body: JSON.stringify({
            widget_id: widget.id,
            user_id: userId,
            role: 'editor',
            accepted,
            accepted_at: accepted ? new Date().toISOString() : null,
          }),
        });
        if (!res.ok) {
          throw new Error(`addCollaborator failed: ${res.status} ${await res.text()}`);
        }
      },
    };

    await fixture.addCollaborator(target.id, options.targetAccepted ?? true);
    return fixture;
  } catch (err) {
    for (const item of [...widgets].reverse()) {
      await fetch(`${supabaseUrl}/rest/v1/widgets?id=eq.${item.id}`, {
        method: 'DELETE',
        headers: serviceHeaders,
      });
    }
    for (const user of [...users].reverse()) {
      await deleteAuthUser(user.id);
    }
    throw err;
  }
}

/** Calls the worker ownership endpoint exactly as the dashboard does. */
function transfer(
  widgetId: string,
  actorUserId: string,
  newOwnerUserId: string,
): Promise<Response> {
  return worker.fetch(
    new Request(`https://api.test/widgets/${widgetId}/ownership`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Dev-User-Id': actorUserId,
        Origin: 'http://localhost:5173',
      },
      body: JSON.stringify({ newOwnerUserId, confirmed: true }),
    }),
    env,
  );
}

/** Service-role widget read used for invariant assertions. */
async function getWidget(id: string): Promise<{ owner_id: string; deleted_at: string | null }> {
  const res = await fetch(`${supabaseUrl}/rest/v1/widgets?id=eq.${id}&select=owner_id,deleted_at`, {
    headers: serviceHeaders,
  });
  if (!res.ok) throw new Error(`getWidget failed: ${res.status}`);
  const rows = (await res.json()) as { owner_id: string; deleted_at: string | null }[];
  const row = rows[0];
  if (!row) throw new Error('widget fixture disappeared');
  return row;
}

/** Service-role collaborator read used for invariant assertions. */
async function listCollaborators(widgetId: string): Promise<CollaboratorRow[]> {
  const res = await fetch(
    `${supabaseUrl}/rest/v1/widget_collaborators?widget_id=eq.${widgetId}` +
      '&select=user_id,role,accepted&order=user_id',
    { headers: serviceHeaders },
  );
  if (!res.ok) throw new Error(`listCollaborators failed: ${res.status}`);
  return (await res.json()) as CollaboratorRow[];
}

/** Counts immutable transfer audit rows for the fixture widget. */
async function transferAuditRows(widgetId: string): Promise<Record<string, unknown>[]> {
  const res = await fetch(
    `${supabaseUrl}/rest/v1/audit_logs?widget_id=eq.${widgetId}` +
      '&action=eq.ownership.transferred&select=actor_user_id,metadata',
    { headers: serviceHeaders },
  );
  if (!res.ok) throw new Error(`transferAuditRows failed: ${res.status}`);
  return (await res.json()) as Record<string, unknown>[];
}

/** Signs a disposable user in through Supabase Auth to obtain a real user JWT. */
async function signIn(user: TestUser): Promise<string> {
  const res = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: anonKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: user.email, password: user.password }),
  });
  if (!res.ok) throw new Error(`signIn failed: ${res.status} ${await res.text()}`);
  const body = (await res.json()) as { access_token?: string };
  if (!body.access_token) throw new Error('signIn returned no access token');
  return body.access_token;
}

/** Direct browser-role invocation probe for the privileged public RPC. */
function directRpc(bearerToken: string, fixture: Fixture): Promise<Response> {
  return fetch(`${supabaseUrl}/rest/v1/rpc/transfer_widget_ownership`, {
    method: 'POST',
    headers: {
      apikey: anonKey,
      Authorization: `Bearer ${bearerToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      p_widget_id: fixture.widget.id,
      p_actor_user_id: fixture.owner.id,
      p_new_owner_user_id: fixture.target.id,
      p_confirmed: true,
    }),
  });
}

run('API ownership transfer (live, atomic RPC)', () => {
  it('blocks browser-role direct RPC access, then transfers atomically once even under duplicate concurrency', async () => {
    const fixture = await createFixture();
    try {
      const ownerToken = await signIn(fixture.owner);
      for (const bearer of [anonKey, ownerToken]) {
        const res = await directRpc(bearer, fixture);
        expect([401, 403, 404]).toContain(res.status);
      }
      expect((await getWidget(fixture.widget.id)).owner_id).toBe(fixture.owner.id);

      // Fire the same valid transfer twice. The database serialization contract
      // allows exactly one winner; the loser must be a typed authorization
      // failure rather than a second mutation or a partial success.
      const responses = await Promise.all([
        transfer(fixture.widget.id, fixture.owner.id, fixture.target.id),
        transfer(fixture.widget.id, fixture.owner.id, fixture.target.id),
      ]);
      const statuses = responses.map((res) => res.status).sort();
      expect(statuses).toEqual([200, 403]);

      const widget = await getWidget(fixture.widget.id);
      expect(widget.owner_id).toBe(fixture.target.id);

      const collaborators = await listCollaborators(fixture.widget.id);
      expect(collaborators).toEqual([
        { user_id: fixture.owner.id, role: 'editor', accepted: true },
      ]);

      const audits = await transferAuditRows(fixture.widget.id);
      expect(audits).toHaveLength(1);
      expect(audits[0]).toMatchObject({
        actor_user_id: fixture.owner.id,
        metadata: {
          previousOwnerId: fixture.owner.id,
          newOwnerId: fixture.target.id,
          previousOwnerNewRole: 'editor',
        },
      });
    } finally {
      await fixture.cleanup();
    }
  });

  it('rejects a pending recipient as a typed 409 and leaves every ownership fact unchanged', async () => {
    const fixture = await createFixture({ targetAccepted: false });
    try {
      const res = await transfer(fixture.widget.id, fixture.owner.id, fixture.target.id);
      expect(res.status).toBe(409);
      await expect(res.json()).resolves.toMatchObject({
        code: 'ownership_transfer_target_not_accepted_collaborator',
      });

      expect((await getWidget(fixture.widget.id)).owner_id).toBe(fixture.owner.id);
      expect(await listCollaborators(fixture.widget.id)).toEqual([
        { user_id: fixture.target.id, role: 'editor', accepted: false },
      ]);
      expect(await transferAuditRows(fixture.widget.id)).toHaveLength(0);
    } finally {
      await fixture.cleanup();
    }
  });

  it("enforces the recipient's widget quota and rolls back all transfer state", async () => {
    const fixture = await createFixture();
    try {
      // The target is free (2 live widgets max); filling both slots makes this
      // transfer one widget over the recipient's own plan entitlement.
      await fixture.createWidget(fixture.target.id, 'target-a');
      await fixture.createWidget(fixture.target.id, 'target-b');

      const res = await transfer(fixture.widget.id, fixture.owner.id, fixture.target.id);
      expect(res.status).toBe(409);
      await expect(res.json()).resolves.toMatchObject({
        code: 'ownership_transfer_widget_quota_exceeded',
        error: "The new owner's plan cannot fit another widget. No ownership changes were made.",
      });

      expect((await getWidget(fixture.widget.id)).owner_id).toBe(fixture.owner.id);
      expect(await listCollaborators(fixture.widget.id)).toEqual([
        { user_id: fixture.target.id, role: 'editor', accepted: true },
      ]);
      expect(await transferAuditRows(fixture.widget.id)).toHaveLength(0);
    } finally {
      await fixture.cleanup();
    }
  });

  it("treats the recipient's canceled paid mirror as free for transfer quotas", async () => {
    const fixture = await createFixture();
    try {
      // A canceled standard row must not retain its five-widget entitlement.
      // The free cap still permits exactly two existing target widgets, so the
      // transferred third widget is over quota only when status is honored.
      await setTier(fixture.target.id, 'standard', 'canceled');
      await fixture.createWidget(fixture.target.id, 'canceled-target-a');
      await fixture.createWidget(fixture.target.id, 'canceled-target-b');

      const res = await transfer(fixture.widget.id, fixture.owner.id, fixture.target.id);
      expect(res.status).toBe(409);
      await expect(res.json()).resolves.toMatchObject({
        code: 'ownership_transfer_widget_quota_exceeded',
      });
      expect((await getWidget(fixture.widget.id)).owner_id).toBe(fixture.owner.id);
      expect(await transferAuditRows(fixture.widget.id)).toHaveLength(0);
    } finally {
      await fixture.cleanup();
    }
  });

  it("treats an owner's canceled paid mirror as free in the collaborator quota trigger", async () => {
    const fixture = await createFixture();
    const extra = await createAuthUser('extra');
    fixture.users.push(extra);
    try {
      // The fixture already consumes the single free collaborator seat with
      // the accepted target. If the raw standard tier were used instead of the
      // canceled subscription's free entitlement, this insert would succeed.
      await setTier(fixture.owner.id, 'standard', 'canceled');
      const res = await fetch(`${supabaseUrl}/rest/v1/widget_collaborators`, {
        method: 'POST',
        headers: serviceHeaders,
        body: JSON.stringify({
          widget_id: fixture.widget.id,
          user_id: extra.id,
          role: 'viewer',
          accepted: false,
        }),
      });

      expect(res.ok).toBe(false);
      expect(await res.text()).toContain('tier_limit_exceeded');
      expect(await listCollaborators(fixture.widget.id)).toEqual([
        { user_id: fixture.target.id, role: 'editor', accepted: true },
      ]);
    } finally {
      await fixture.cleanup();
    }
  });

  it("enforces the recipient's collaborator quota without dropping seats or partially transferring", async () => {
    const fixture = await createFixture();
    try {
      // A second member makes the post-transfer seat count 2. The target is
      // free (1 seat max), so the transfer must fail even though the current
      // standard owner is allowed to have both members.
      const extra = await createAuthUser('extra');
      fixture.users.push(extra);
      await fixture.addCollaborator(extra.id, true);

      const res = await transfer(fixture.widget.id, fixture.owner.id, fixture.target.id);
      expect(res.status).toBe(409);
      await expect(res.json()).resolves.toMatchObject({
        code: 'ownership_transfer_collaborator_quota_exceeded',
        error:
          "The new owner's plan cannot fit this widget's current collaborators. " +
          'No collaborators were removed.',
      });

      expect((await getWidget(fixture.widget.id)).owner_id).toBe(fixture.owner.id);
      const collaborators = await listCollaborators(fixture.widget.id);
      expect(collaborators).toHaveLength(2);
      expect(collaborators.map((row) => row.user_id).sort()).toEqual(
        [fixture.target.id, extra.id].sort(),
      );
      expect(await transferAuditRows(fixture.widget.id)).toHaveLength(0);
    } finally {
      await fixture.cleanup();
    }
  });

  it('rejects transfer of a tombstoned widget as a typed conflict without mutation', async () => {
    const fixture = await createFixture();
    try {
      const tombstone = await fetch(`${supabaseUrl}/rest/v1/widgets?id=eq.${fixture.widget.id}`, {
        method: 'PATCH',
        headers: serviceHeaders,
        body: JSON.stringify({ deleted_at: new Date().toISOString() }),
      });
      if (!tombstone.ok) throw new Error(`tombstone fixture failed: ${tombstone.status}`);

      const res = await transfer(fixture.widget.id, fixture.owner.id, fixture.target.id);
      expect(res.status).toBe(409);

      expect((await getWidget(fixture.widget.id)).owner_id).toBe(fixture.owner.id);
      expect(await listCollaborators(fixture.widget.id)).toEqual([
        { user_id: fixture.target.id, role: 'editor', accepted: true },
      ]);
      expect(await transferAuditRows(fixture.widget.id)).toHaveLength(0);
    } finally {
      await fixture.cleanup();
    }
  });
});
