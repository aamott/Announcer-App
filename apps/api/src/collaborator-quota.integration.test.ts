/**
 * Live API collaborator-quota test (hosted Supabase, dev-auth pattern).
 *
 * Proves the standard-tier collaborator cap (5 seats, owner excluded — spec:
 * plans/features/auth.md) holds end-to-end on the seeded test widget, and that
 * the database-level `enforce_collaborator_quota` trigger backstop (migration
 * `enforce_tier_quotas`) cannot be raced:
 *   1. Sequential invites succeed up to the cap (each 200).
 *   2. Parallel over-cap invites never push the widget past the cap — losers
 *      surface the typed 409 limit response, never a 500.
 *   3. The invite beyond the cap returns the typed 409 limit message.
 *
 * Invitees must be existing users (Phase 1 invitation limitation), so fresh
 * disposable accounts are provisioned through the Supabase admin API like
 * scripts/seed-test-data.mjs does. Runs serialized with the other live API
 * suites (fileParallelism: false) and NEVER touches the seeded user's
 * subscription or tier. Collaborator rows created here are removed via
 * service-role REST afterwards so the seeded widget returns to its prior
 * state. Skips when unconfigured.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import worker from './index.js';
import type { Env } from './env.js';

const supabaseUrl = process.env.SUPABASE_URL ?? '';
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
const ownerId = process.env.TEST_USER_ID;
const widgetId = process.env.TEST_WIDGET_ID;

const ready = Boolean(supabaseUrl && serviceKey && ownerId && widgetId);
const run = describe.skipIf(!ready);

/** Standard-tier per-widget collaborator cap (spec: plans/features/auth.md). */
const STANDARD_COLLABORATOR_LIMIT = 5;
/** Seats deliberately left open for the concurrency race phase. */
const RACE_SEATS = 2;

const env: Env = {
  SUPABASE_URL: supabaseUrl,
  SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY ?? '',
  SUPABASE_SERVICE_ROLE_KEY: serviceKey,
  STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY ?? '',
  ALLOWED_ORIGINS: 'http://localhost:5173',
  PAYG_CENTS_PER_VIEW: '0.05',
  ALLOW_DEV_AUTH: 'true',
  // RESEND_API_KEY deliberately unset: invite emails no-op in this suite.
};

const serviceHeaders = {
  apikey: serviceKey,
  Authorization: `Bearer ${serviceKey}`,
  'Content-Type': 'application/json',
};

/** Service-role REST read of the widget's current collaborator rows. */
async function listCollaboratorRows(): Promise<{ id: string; user_id: string }[]> {
  const res = await fetch(
    `${supabaseUrl}/rest/v1/widget_collaborators?widget_id=eq.${widgetId}&select=id,user_id`,
    { headers: serviceHeaders },
  );
  if (!res.ok) throw new Error(`listCollaboratorRows failed: ${res.status}`);
  return (await res.json()) as { id: string; user_id: string }[];
}

/** Creates a disposable invitee account through the Supabase admin API. */
async function createInvitee(): Promise<{ id: string; email: string }> {
  const email = `quota.collab.${Date.now()}.${Math.random().toString(16).slice(2, 8)}@example.test`;
  const res = await fetch(`${supabaseUrl}/auth/v1/admin/users`, {
    method: 'POST',
    headers: serviceHeaders,
    body: JSON.stringify({ email, password: 'Sup3r-Secret-Pw!', email_confirm: true }),
  });
  if (!res.ok) throw new Error(`createInvitee failed: ${res.status}`);
  const user = (await res.json()) as { id: string };
  return { id: user.id, email };
}

/** Deletes an auth user through the Supabase admin API (best-effort cleanup). */
async function deleteAuthUser(id: string): Promise<void> {
  await fetch(`${supabaseUrl}/auth/v1/admin/users/${id}`, {
    method: 'DELETE',
    headers: serviceHeaders,
  });
}

/** Invites an email to the seeded widget through the real worker pipeline. */
function invite(email: string): Promise<Response> {
  return worker.fetch(
    new Request(`https://api.test/widgets/${widgetId}/collaborators`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Dev-User-Id': ownerId as string,
        Origin: 'http://localhost:5173',
      },
      body: JSON.stringify({ email, role: 'viewer' }),
    }),
    env,
  );
}

run('API collaborator quota (live, DB trigger-enforced)', () => {
  const invitees: { id: string; email: string }[] = [];
  let initialCount = 0;

  beforeAll(async () => {
    // Seed precondition: the fixture widget is live, owned by the seeded user,
    // and the owner is on the standard tier (collaborator cap 5).
    const widgetRes = await fetch(
      `${supabaseUrl}/rest/v1/widgets?id=eq.${widgetId}&select=owner_id,deleted_at`,
      { headers: serviceHeaders },
    );
    const widgets = (await widgetRes.json()) as { owner_id: string; deleted_at: string | null }[];
    expect(widgets[0]?.owner_id).toBe(ownerId);
    expect(widgets[0]?.deleted_at).toBeNull();

    const subRes = await fetch(
      `${supabaseUrl}/rest/v1/subscriptions?user_id=eq.${ownerId}&select=tier`,
      { headers: serviceHeaders },
    );
    const subs = (await subRes.json()) as { tier: string }[];
    expect(subs[0]?.tier).toBe('standard');

    // Remaining seats are computed dynamically — never hardcoded — so dirty
    // fixture state is handled explicitly rather than silently assumed.
    initialCount = (await listCollaboratorRows()).length;
    const seats = STANDARD_COLLABORATOR_LIMIT - initialCount;
    if (seats < RACE_SEATS) {
      throw new Error(
        `Seeded widget has ${initialCount} collaborator rows; need at least ` +
          `${RACE_SEATS} free seats to run the quota suite. Clean up debris first.`,
      );
    }
  });

  afterAll(async () => {
    // Remove only the collaborator rows this run created; pre-existing rows
    // (part of the fixture's prior state) are untouched.
    const ids = invitees.map((u) => u.id);
    if (ids.length > 0) {
      await fetch(
        `${supabaseUrl}/rest/v1/widget_collaborators?widget_id=eq.${widgetId}` +
          `&user_id=in.(${ids.join(',')})`,
        { method: 'DELETE', headers: serviceHeaders },
      );
    }
    for (const user of invitees) {
      await deleteAuthUser(user.id);
    }
  });

  /** Provisions an invitee (tracked for cleanup) and invites them. */
  async function provisionAndInvite(): Promise<Response> {
    const invitee = await createInvitee();
    invitees.push(invitee);
    return invite(invitee.email);
  }

  it('fills seats up to one boundary below the cap with 200s', async () => {
    // Leave RACE_SEATS seats open for the concurrency phase; everything before
    // that is exercised sequentially to prove in-cap invites succeed.
    const seats = STANDARD_COLLABORATOR_LIMIT - initialCount;
    const sequentialInvites = seats - RACE_SEATS;
    for (let i = 0; i < sequentialInvites; i += 1) {
      const res = await provisionAndInvite();
      expect(res.status).toBe(200);
    }
    const rows = await listCollaboratorRows();
    expect(rows.length).toBe(STANDARD_COLLABORATOR_LIMIT - RACE_SEATS);
  });

  it('never exceeds the cap under concurrent invites; losers get the typed 409', async () => {
    // RACE_SEATS seats remain; fire more parallel invites than that. Without
    // the per-widget advisory lock + trigger, the application-level
    // count-then-insert race lets multiple over-cap invites through.
    const parallel = RACE_SEATS + 3;
    const responses = await Promise.all(
      Array.from({ length: parallel }, () => provisionAndInvite()),
    );

    // No response may be a 500: over-cap rejections are client-visible
    // conflicts, whether surfaced by the application check or the DB trigger.
    const statuses = responses.map((r) => r.status);
    for (const res of responses) {
      expect([200, 409]).toContain(res.status);
    }
    const successes = statuses.filter((s) => s === 200).length;
    expect(successes).toBeLessThanOrEqual(RACE_SEATS);

    // The cap invariant: exactly RACE_SEATS of the racers won, and the widget
    // sits exactly at the standard-tier cap — never beyond it.
    const rows = await listCollaboratorRows();
    expect(rows.length).toBe(STANDARD_COLLABORATOR_LIMIT);

    // Every losing invite carries the typed limit message, not a raw failure.
    for (const res of responses) {
      if (res.status === 409) {
        const body = (await res.json()) as { error?: string };
        expect(body.error ?? '').toContain('standard plan limit of 5 collaborators');
      }
    }
  });

  it('rejects the invite beyond the cap with the typed 409 limit message', async () => {
    const res = await provisionAndInvite();
    expect(res.status).toBe(409);
    const body = (await res.json()) as { error?: string };
    expect(body.error).toBe(
      'You have reached the standard plan limit of 5 collaborators. ' +
        'Upgrade your plan to invite more.',
    );
  });
});
