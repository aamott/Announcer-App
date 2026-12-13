import { describe, expect, it, vi } from 'vitest';
import {
  retryDueNotifications,
  retryNotification,
  sendNotification,
  type NotificationDeps,
} from './orchestrator.js';
import { InMemoryNotificationStore, RecordingTransport } from './testing.js';
import { buildVerificationEmail } from './templates/index.js';

const content = buildVerificationEmail({ verificationUrl: 'https://app.example.com/verify?t=1' });

function deps(
  transport: RecordingTransport,
): NotificationDeps & { store: InMemoryNotificationStore } {
  const store = new InMemoryNotificationStore();
  return { store, transport };
}

describe('sendNotification', () => {
  it('persists a pending row, sends, then marks it sent', async () => {
    const transport = new RecordingTransport({ messageId: 'msg_1' });
    const d = deps(transport);

    const result = await sendNotification(d, {
      userId: 'user_1',
      to: 'a@example.com',
      kind: 'account.verification',
      content,
    });

    expect(result.status).toBe('sent');
    expect(result.deduplicated).toBe(false);
    expect(result.providerMessageId).toBe('msg_1');
    expect(transport.sent).toHaveLength(1);

    const rows = d.store.all();
    expect(rows).toHaveLength(1);
    expect(rows[0]?.status).toBe('sent');
    expect(rows[0]?.kind).toBe('account.verification');
    expect(rows[0]?.sentAt).not.toBeNull();
    expect(rows[0]?.payload.providerMessageId).toBe('msg_1');
  });

  it('persists recipient_email and a null user_id for accountless recipients', async () => {
    const transport = new RecordingTransport({ messageId: 'msg_1' });
    const d = deps(transport);

    const result = await sendNotification(d, {
      userId: null,
      to: 'invitee@example.com',
      kind: 'collaboration.invite_revoked',
      content,
    });

    expect(result.status).toBe('sent');
    const row = d.store.all()[0];
    expect(row?.userId).toBeNull();
    expect(row?.recipientEmail).toBe('invitee@example.com');
    expect(transport.sent[0]?.to).toBe('invitee@example.com');
  });

  it('persists recipient_email alongside user_id when the account is known', async () => {
    const transport = new RecordingTransport();
    const d = deps(transport);

    await sendNotification(d, {
      userId: 'user_1',
      to: 'a@example.com',
      kind: 'account.verification',
      content,
    });

    const row = d.store.all()[0];
    expect(row?.userId).toBe('user_1');
    expect(row?.recipientEmail).toBe('a@example.com');
  });

  it('marks the row failed (not thrown) when the transport fails, preserving it for retry', async () => {
    const transport = new RecordingTransport({ failFirst: 1 });
    const d = deps(transport);

    const result = await sendNotification(d, {
      userId: 'user_1',
      to: 'a@example.com',
      kind: 'account.verification',
      content,
    });

    expect(result.status).toBe('failed');
    expect(result.error).toMatch(/transient/i);
    const row = d.store.all()[0];
    expect(row?.status).toBe('failed');
    expect(row?.payload.attempts).toBe(1);
    // The rendered email is persisted so a later retry can resend it.
    expect((row?.payload.email as { subject: string }).subject).toBe(content.subject);
  });

  it('is idempotent: a second send with the same key does not resend', async () => {
    const transport = new RecordingTransport();
    const d = deps(transport);
    const params = {
      userId: 'user_1',
      to: 'a@example.com',
      kind: 'account.verification' as const,
      content,
      idempotencyKey: 'verify:user_1',
    };

    const first = await sendNotification(d, params);
    const second = await sendNotification(d, params);

    expect(first.deduplicated).toBe(false);
    expect(second.deduplicated).toBe(true);
    expect(second.notificationId).toBe(first.notificationId);
    expect(transport.sent).toHaveLength(1); // sent exactly once
    expect(d.store.all()).toHaveLength(1); // no duplicate row
  });

  it('dedupe expires after the window: a repeat transition re-notifies', async () => {
    // Concurrent duplicate invocations of one transition must collapse, but a
    // genuine repeat of the same transition later (re-role to the same role,
    // removal after re-invite) is a distinct event and must send.
    let now = new Date('2026-01-01T00:00:00.000Z');
    const transport = new RecordingTransport();
    const store = new InMemoryNotificationStore({ now: () => now });
    const d: NotificationDeps & { store: InMemoryNotificationStore } = { store, transport };
    const params = {
      userId: 'user_1',
      to: 'a@example.com',
      kind: 'account.verification' as const,
      content,
      idempotencyKey: 'verify:user_1',
    };

    const first = await sendNotification(d, params);
    now = new Date(now.getTime() + 61 * 60 * 1000); // beyond the 1h window
    const repeat = await sendNotification(d, params);

    expect(repeat.deduplicated).toBe(false);
    expect(repeat.notificationId).not.toBe(first.notificationId);
    expect(transport.sent).toHaveLength(2);
    expect(store.all()).toHaveLength(2);
  });

  it('normalizes control characters in the subject for the stored payload and transport input', async () => {
    const transport = new RecordingTransport();
    const d = deps(transport);
    const dirty = { ...content, subject: 'Verify\r\nBcc: evil@example.com\tnow' };

    await sendNotification(d, {
      userId: 'user_1',
      to: 'a@example.com',
      kind: 'account.verification',
      content: dirty,
    });

    // Persisted payload holds the normalized, single-line subject.
    const persisted = (d.store.all()[0]?.payload.email as { subject: string }).subject;
    expect(persisted).toBe('Verify Bcc: evil@example.com now');
    expect(persisted).not.toMatch(/[\r\n\t]/);
    // The transport receives the same normalized subject.
    expect(transport.sent[0]?.subject).toBe('Verify Bcc: evil@example.com now');
  });

  it('preserves normal subjects exactly', async () => {
    const transport = new RecordingTransport();
    const d = deps(transport);

    await sendNotification(d, {
      userId: 'user_1',
      to: 'a@example.com',
      kind: 'account.verification',
      content,
    });

    expect(transport.sent[0]?.subject).toBe(content.subject);
    const persisted = (d.store.all()[0]?.payload.email as { subject: string }).subject;
    expect(persisted).toBe(content.subject);
  });

  it('retries an existing failed row (same key) instead of creating a duplicate', async () => {
    // Fails on the first attempt, succeeds on the second.
    const transport = new RecordingTransport({ failFirst: 1 });
    const d = deps(transport);
    const params = {
      userId: 'user_1',
      to: 'a@example.com',
      kind: 'account.verification' as const,
      content,
      idempotencyKey: 'verify:user_1',
    };

    const first = await sendNotification(d, params);
    expect(first.status).toBe('failed');

    const second = await sendNotification(d, params);
    expect(second.status).toBe('sent');
    expect(second.notificationId).toBe(first.notificationId);
    expect(d.store.all()).toHaveLength(1);
  });

  it('claims one row and sends once for concurrent copies of a transition', async () => {
    const transport = new RecordingTransport();
    const d = deps(transport);
    const params = {
      userId: 'user_1',
      to: 'a@example.com',
      kind: 'account.verification' as const,
      content,
      idempotencyKey: 'concurrent-key',
    };
    const results = await Promise.all([sendNotification(d, params), sendNotification(d, params)]);
    expect(new Set(results.map((result) => result.notificationId)).size).toBe(1);
    expect(results[1]).toMatchObject({ deduplicated: true, status: 'pending' });
    expect(transport.sent).toHaveLength(1);
  });

  it('replays the provider key when an accepted send could not be recorded', async () => {
    let now = new Date('2026-01-01T00:00:00Z');
    const store = new InMemoryNotificationStore({ now: () => now });
    const transport = new RecordingTransport();
    vi.spyOn(store, 'markSent').mockRejectedValueOnce(new Error('database unavailable'));
    const failed = vi.spyOn(store, 'markFailed');
    const d = { store, transport };
    const params = {
      userId: 'user_1',
      to: 'a@example.com',
      kind: 'account.verification' as const,
      content,
      idempotencyKey: 'accepted-unrecorded',
    };

    const first = await sendNotification(d, params);
    expect(first.status).toBe('sent');
    expect(store.all()[0]?.status).toBe('pending');
    expect(failed).not.toHaveBeenCalled();
    await sendNotification(d, params);
    expect(transport.sent).toHaveLength(1);

    now = new Date('2026-01-02T03:00:00Z');
    await retryDueNotifications(d);
    expect(transport.sent).toHaveLength(2);
    expect(transport.sent[1]?.idempotencyKey).toBe(`notification/${first.notificationId}`);
    expect(transport.sent[1]).toEqual(transport.sent[0]);
    expect(store.all()[0]?.status).toBe('sent');
    await retryDueNotifications(d);
    expect(transport.sent).toHaveLength(2);
  });
});

describe('retryNotification', () => {
  it('resends a failed notification from its persisted payload', async () => {
    const transport = new RecordingTransport({ failFirst: 1 });
    const d = deps(transport);

    const first = await sendNotification(d, {
      userId: 'user_1',
      to: 'a@example.com',
      kind: 'account.verification',
      content,
    });
    expect(first.status).toBe('failed');

    const retried = await retryNotification(d, first.notificationId);
    expect(retried.status).toBe('sent');
    expect(transport.sent).toHaveLength(2);
    expect(d.store.all()[0]?.status).toBe('sent');
  });

  it('does not resend an already-sent notification', async () => {
    const transport = new RecordingTransport();
    const d = deps(transport);

    const first = await sendNotification(d, {
      userId: 'user_1',
      to: 'a@example.com',
      kind: 'account.verification',
      content,
    });

    const retried = await retryNotification(d, first.notificationId);
    expect(retried.deduplicated).toBe(true);
    expect(transport.sent).toHaveLength(1);
  });

  it('normalizes the subject when retrying a legacy payload persisted before normalization', async () => {
    const transport = new RecordingTransport();
    const d = deps(transport);

    // Simulate a row persisted before subject normalization existed: the stored
    // payload still carries raw CR/LF/control characters.
    const { record: legacy } = await d.store.create({
      userId: 'user_1',
      recipientEmail: 'a@example.com',
      channel: 'email',
      kind: 'account.verification',
      payload: {
        email: {
          to: 'a@example.com',
          subject: 'Reset\r\nBcc: evil@example.com',
          html: content.html,
          text: content.text,
        },
      },
    });

    await d.store.markFailed(legacy, 'previous delivery failed');
    const retried = await retryNotification(d, legacy.id);
    expect(retried.status).toBe('sent');
    expect(transport.sent[0]?.subject).toBe('Reset Bcc: evil@example.com');
  });

  it('throws for an unknown notification id', async () => {
    const transport = new RecordingTransport();
    const d = deps(transport);
    await expect(retryNotification(d, 'missing')).rejects.toThrow(/not found/);
  });
});
