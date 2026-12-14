/**
 * Live Stripe webhook integration test (Stripe test mode + hosted Supabase).
 *
 * Proves the production webhook path end-to-end: a signed subscription event is
 * accepted by the worker, the handler re-retrieves Stripe truth, and the local
 * subscription mirror converges back after deliberate corruption. Replaying the
 * byte-identical signed event must converge to the same state, demonstrating
 * idempotency without a processed-event table. Skips when unconfigured.
 */
import { webcrypto } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { BillingStatus } from '@announceit/types';
import worker from './index.js';
import type { Env } from './env.js';
import type { SubscriptionRow } from './supabase.js';
import { withBillingFixture } from './billing.integration.fixture.js';

// Node < 19 does not expose Web Crypto as a global; both the test signer and
// stripe-node's offline SubtleCrypto verifier need it.
if (!globalThis.crypto?.subtle) {
  Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });
}

const SUPABASE_URL = process.env.SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const ready = Boolean(
  SUPABASE_URL && SERVICE_KEY && process.env.STRIPE_SECRET_KEY?.includes('test'),
);
const run = describe.skipIf(!ready);

// Test-only shared string, not a real credential: this test signs its own
// payloads and webhook verification is offline HMAC, so any shared string works.
const STRIPE_WEBHOOK_SECRET = 'whsec_integration_test_secret';

const env: Env = {
  SUPABASE_URL: process.env.SUPABASE_URL ?? '',
  SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY ?? '',
  SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY ?? '',
  STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY ?? '',
  STRIPE_WEBHOOK_SECRET,
  ALLOWED_ORIGINS: 'http://localhost:5173',
  PAYG_CENTS_PER_VIEW: '0.05',
  ALLOW_DEV_AUTH: 'true',
};

interface WebhookResponseBody {
  readonly received?: boolean;
  readonly patched?: boolean;
  readonly error?: string;
}

/** Signs a payload the way Stripe would, using Web Crypto HMAC-SHA256. */
async function signPayload(payload: string, secret: string): Promise<string> {
  const timestamp = Math.floor(Date.now() / 1000);
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signed = await crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode(`${timestamp}.${payload}`),
  );
  const hex = Array.from(new Uint8Array(signed))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `t=${timestamp},v1=${hex}`;
}

/** Changes one hex digit while preserving the Stripe signature header shape. */
function tamperSignature(signature: string): string {
  const [timestampPart, hex] = signature.split(',v1=');
  const firstDigit = hex?.[0];
  if (!timestampPart || !hex || !firstDigit) {
    throw new Error('Cannot tamper malformed test signature');
  }
  const replacement = firstDigit === '0' ? '1' : '0';
  return `${timestampPart},v1=${replacement}${hex.slice(1)}`;
}

function call(userId: string, method: string, path: string, body?: unknown): Promise<Response> {
  const init: RequestInit = {
    method,
    headers: {
      'Content-Type': 'application/json',
      'X-Dev-User-Id': userId as string,
      Origin: 'http://localhost:5173',
    },
  };
  if (body !== undefined) init.body = JSON.stringify(body);
  return worker.fetch(new Request(`https://api.test${path}`, init), env);
}

function postWebhook(payload: string, signature: string | null): Promise<Response> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (signature) headers['stripe-signature'] = signature;
  return worker.fetch(
    new Request('https://api.test/billing/webhook', { method: 'POST', headers, body: payload }),
    env,
  );
}

function restHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return {
    apikey: SERVICE_KEY as string,
    Authorization: `Bearer ${SERVICE_KEY}`,
    'Content-Type': 'application/json',
    ...extra,
  };
}

const MIRROR_COLUMNS =
  'user_id,tier,status,stripe_subscription_id,stripe_customer_id,' +
  'payg_enabled,spending_cap_cents,current_period_start,current_period_end';

/** Reads only the stable mirrored subscription columns for the test user. */
async function readMirror(userId: string): Promise<SubscriptionRow> {
  if (!SUPABASE_URL) throw new Error('readMirror is missing test configuration');
  const res = await fetch(
    `${SUPABASE_URL}/rest/v1/subscriptions?user_id=eq.${encodeURIComponent(userId)}` +
      `&select=${MIRROR_COLUMNS}&limit=1`,
    { headers: restHeaders() },
  );
  if (!res.ok) throw new Error(`readMirror failed: ${res.status}`);
  const rows = (await res.json()) as SubscriptionRow[];
  const row = rows[0];
  if (!row) throw new Error('readMirror returned no subscription row');
  return row;
}

/** Deliberately corrupts the mirror so reconciliation has observable work to do. */
async function corruptMirror(userId: string): Promise<void> {
  if (!SUPABASE_URL) throw new Error('corruptMirror is missing test configuration');
  const res = await fetch(
    `${SUPABASE_URL}/rest/v1/subscriptions?user_id=eq.${encodeURIComponent(userId)}`,
    {
      method: 'PATCH',
      headers: restHeaders({ Prefer: 'return=minimal' }),
      body: JSON.stringify({ tier: 'free', status: 'incomplete' }),
    },
  );
  if (!res.ok) throw new Error(`corruptMirror failed: ${res.status}`);
}

async function restoreMirror(userId: string, row: SubscriptionRow): Promise<void> {
  if (!SUPABASE_URL) throw new Error('restoreMirror is missing test configuration');
  const res = await fetch(
    `${SUPABASE_URL}/rest/v1/subscriptions?user_id=eq.${encodeURIComponent(userId)}`,
    {
      method: 'PATCH',
      headers: restHeaders({ Prefer: 'return=minimal' }),
      body: JSON.stringify(row),
    },
  );
  if (!res.ok) throw new Error(`restoreMirror failed: ${res.status}`);
}

/**
 * The signed event identifies the customer and subscription; reconciliation
 * reads the subscription state from Stripe.
 */
function subscriptionPayload(
  type: 'customer.subscription.updated' | 'customer.subscription.deleted',
  subscriptionId: string,
  customerId: string,
): string {
  return JSON.stringify({
    id: `evt_integration_${crypto.randomUUID()}`,
    object: 'event',
    type,
    data: { object: { id: subscriptionId, object: 'subscription', customer: customerId } },
  });
}

run('Stripe webhook endpoint (live)', () => {
  it('reconciles a corrupted mirror and converges identically on replay', async () => {
    await withBillingFixture(env, async ({ userId }) => {
      let mirrorCorrupted = false;
      let initialMirror: SubscriptionRow | null = null;
      try {
        initialMirror = await readMirror(userId);
        expect(initialMirror.stripe_subscription_id).toBeTruthy();
        expect(initialMirror.stripe_customer_id).toBeTruthy();
        const subscriptionId = initialMirror.stripe_subscription_id;
        const customerId = initialMirror.stripe_customer_id;
        if (!subscriptionId || !customerId) {
          throw new Error('Expected mirror to contain Stripe subscription and customer ids');
        }

        // Create observable room for the webhook to act: without reconciliation,
        // the mirror remains free/incomplete and the later status assertion fails.
        await corruptMirror(userId);
        mirrorCorrupted = true;
        const corruptedMirror = await readMirror(userId);
        expect(corruptedMirror.tier).toBe('free');
        expect(corruptedMirror.status).toBe('incomplete');

        const payload = subscriptionPayload(
          'customer.subscription.updated',
          subscriptionId,
          customerId,
        );
        const signature = await signPayload(payload, STRIPE_WEBHOOK_SECRET);

        const firstRes = await postWebhook(payload, signature);
        expect(firstRes.status).toBe(200);
        const firstBody = (await firstRes.json()) as WebhookResponseBody;
        expect(firstBody.received).toBe(true);
        expect(firstBody.patched).toBe(true);

        // Public API proof: the dashboard-facing mirror state converged back to
        // the live Stripe subscription instead of trusting stale payload fields.
        const statusRes = await call(userId, 'GET', '/billing/status');
        expect(statusRes.status).toBe(200);
        const status = (await statusRes.json()) as BillingStatus;
        expect(status.tier).toBe('standard');
        expect(status.status).toBe('active');

        const convergedMirror = await readMirror(userId);
        expect(convergedMirror.tier).toBe('standard');
        expect(convergedMirror.status).toBe('active');
        expect(convergedMirror.stripe_subscription_id).toBe(subscriptionId);
        expect(convergedMirror.stripe_customer_id).toBe(customerId);

        // Stripe retries are byte-identical. Reconciliation must converge to the
        // same mirror state rather than applying an incremental event effect.
        const replayRes = await postWebhook(payload, signature);
        expect(replayRes.status).toBe(200);
        const replayBody = (await replayRes.json()) as WebhookResponseBody;
        expect(replayBody.received).toBe(true);
        expect(replayBody.patched).toBe(true);
        const replayedMirror = await readMirror(userId);
        expect(replayedMirror).toEqual(convergedMirror);
        mirrorCorrupted = false;

        // A delayed cancellation for another subscription on the same customer
        // is acknowledged without looking up the retired subscription in Stripe.
        const retired = subscriptionPayload(
          'customer.subscription.deleted',
          'sub_retired_fixture',
          customerId,
        );
        const ignored = await postWebhook(
          retired,
          await signPayload(retired, STRIPE_WEBHOOK_SECRET),
        );
        expect(ignored.status).toBe(200);
        expect(((await ignored.json()) as WebhookResponseBody).patched).toBe(false);
        expect(await readMirror(userId)).toEqual(convergedMirror);

        // Negative controls: the route remains closed to unsigned and forged input.
        const tamperedRes = await postWebhook(payload, tamperSignature(signature));
        expect(tamperedRes.status).toBe(400);
        expect(((await tamperedRes.json()) as WebhookResponseBody).error).toBe('invalid_signature');

        const unsignedRes = await postWebhook(payload, null);
        expect(unsignedRes.status).toBe(400);
        expect(((await unsignedRes.json()) as WebhookResponseBody).error).toBe('missing_signature');
      } finally {
        // If any assertion interrupts the flow after corruption, restore through
        // the real billing path so the other serialized live suites inherit a
        // standard/active test user rather than test debris.
        if (mirrorCorrupted && initialMirror) await restoreMirror(userId, initialMirror);
      }
    });
  });
});
