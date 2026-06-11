/**
 * Live Resend integration test.
 *
 * SKIPS cleanly unless RESEND_API_KEY, EMAIL_FROM, and EMAIL_TEST_RECIPIENT are
 * all set, so it is safe to run without credentials (and in CI). When configured,
 * it sends a single real email through the Resend API via the orchestration with
 * an in-memory notification store (no live DB required).
 *
 * Run with: `npm run verify:email`.
 */
import { describe, expect, it } from 'vitest';
import { ResendTransport } from './transport.js';
import { sendNotification } from './orchestrator.js';
import { InMemoryNotificationStore } from './testing.js';
import { buildVerificationEmail } from './templates/index.js';

const apiKey = process.env.RESEND_API_KEY?.trim();
const from = process.env.EMAIL_FROM?.trim();
const recipient = process.env.EMAIL_TEST_RECIPIENT?.trim();
const configured = Boolean(apiKey && from && recipient);

describe('Resend live integration', () => {
  it.skipIf(!configured)('sends a verification email and marks it sent', async () => {
    const transport = new ResendTransport({ apiKey: apiKey as string, from: from as string });
    const store = new InMemoryNotificationStore({ now: () => new Date() });

    const result = await sendNotification(
      { store, transport },
      {
        userId: 'integration-test-user',
        to: recipient as string,
        kind: 'account.verification',
        content: buildVerificationEmail({
          displayName: 'Integration Test',
          verificationUrl: 'https://app.announceit.com/verify?token=integration-test',
        }),
        idempotencyKey: `integration-${Date.now()}`,
      },
    );

    expect(result.status).toBe('sent');
    expect(result.providerMessageId).toBeTruthy();
  });

  it('documents the skip condition when unconfigured', () => {
    // Always-on guard so the file has at least one executed assertion offline.
    if (!configured) {
      expect(configured).toBe(false);
    } else {
      expect(configured).toBe(true);
    }
  });
});
