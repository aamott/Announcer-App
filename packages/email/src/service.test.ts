import { describe, expect, it } from 'vitest';
import { createEmailService } from './service.js';
import { InMemoryNotificationStore, RecordingTransport } from './testing.js';

function setup() {
  const store = new InMemoryNotificationStore();
  const transport = new RecordingTransport();
  const service = createEmailService({ store, transport });
  return { store, transport, service };
}

describe('createEmailService', () => {
  it('routes each notification to the correct kind and sends it', async () => {
    const { store, transport, service } = setup();

    await service.sendVerification({
      userId: 'u1',
      to: 'a@example.com',
      verificationUrl: 'https://x/verify',
    });
    await service.sendPasswordReset({
      userId: 'u1',
      to: 'a@example.com',
      resetUrl: 'https://x/reset',
    });
    await service.sendBudgetWarning80({
      userId: 'u1',
      to: 'a@example.com',
      spendingCapCents: 2000,
      accruedCents: 1600,
      manageBillingUrl: 'https://x/billing',
    });
    await service.sendBudgetWarning90({
      userId: 'u1',
      to: 'a@example.com',
      spendingCapCents: 2000,
      accruedCents: 1800,
      manageBillingUrl: 'https://x/billing',
    });
    await service.sendPaymentFailure({
      userId: 'u1',
      to: 'a@example.com',
      amountCents: 999,
      manageBillingUrl: 'https://x/billing',
    });
    await service.sendInviteSent({
      userId: 'u1',
      to: 'b@example.com',
      inviterName: 'Ada',
      widgetName: 'W',
      role: 'editor',
      acceptUrl: 'https://x/invite',
    });
    await service.sendInviteAccepted({
      userId: 'u1',
      to: 'a@example.com',
      collaboratorName: 'Bob',
      widgetName: 'W',
      role: 'editor',
    });
    await service.sendInviteDeclined({
      userId: 'u1',
      to: 'a@example.com',
      inviteeEmail: 'jo@example.com',
      widgetName: 'W',
      role: 'viewer',
    });
    await service.sendInviteRevoked({
      userId: null,
      to: 'jo@example.com',
      widgetName: 'W',
      revokedByName: 'Ada',
    });
    await service.sendCollaboratorRemoved({
      userId: 'u2',
      to: 'b@example.com',
      widgetName: 'W',
      removedByName: 'Ada',
      role: 'editor',
    });
    await service.sendRoleChanged({
      userId: 'u2',
      to: 'b@example.com',
      widgetName: 'W',
      changedByName: 'Ada',
      oldRole: 'viewer',
      newRole: 'editor',
    });
    await service.sendOwnershipTransferred({
      userId: 'u1',
      to: 'a@example.com',
      widgetName: 'W',
      newOwnerName: 'Bob',
      previousOwnerName: 'Ada',
      isNewOwner: false,
    });

    const kinds = store.all().map((r) => r.kind);
    expect(kinds).toEqual([
      'account.verification',
      'account.password_reset',
      'billing.budget_warning_80',
      'billing.budget_warning_90',
      'billing.payment_failure',
      'collaboration.invite_sent',
      'collaboration.invite_accepted',
      'collaboration.invite_declined',
      'collaboration.invite_revoked',
      'collaboration.collaborator_removed',
      'collaboration.role_changed',
      'collaboration.ownership_transferred',
    ]);
    expect(transport.sent).toHaveLength(12);
    expect(store.all().every((r) => r.status === 'sent')).toBe(true);
  });

  it('persists recipient_email and null user_id for accountless sends', async () => {
    const { store, service } = setup();
    await service.sendInviteRevoked({
      userId: null,
      to: 'jo@example.com',
      widgetName: 'W',
      revokedByName: 'Ada',
      idempotencyKey: 'invite-revoked:w1:jo@example.com',
    });
    const row = store.all()[0];
    expect(row?.userId).toBeNull();
    expect(row?.recipientEmail).toBe('jo@example.com');
    expect(row?.payload.idempotencyKey).toBe('invite-revoked:w1:jo@example.com');
  });

  it('passes the idempotency key and metadata through to the persisted row', async () => {
    const { store, service } = setup();
    await service.sendVerification({
      userId: 'u1',
      to: 'a@example.com',
      verificationUrl: 'https://x/verify',
      idempotencyKey: 'verify:u1',
      metadata: { widgetId: 'w1' },
    });
    const row = store.all()[0];
    expect(row?.payload.idempotencyKey).toBe('verify:u1');
    expect(row?.payload.widgetId).toBe('w1');
  });

  it('retries via the service facade', async () => {
    const store = new InMemoryNotificationStore();
    const transport = new RecordingTransport({ failFirst: 1 });
    const service = createEmailService({ store, transport });

    const first = await service.sendVerification({
      userId: 'u1',
      to: 'a@example.com',
      verificationUrl: 'https://x/verify',
    });
    expect(first.status).toBe('failed');

    const retried = await service.retry(first.notificationId);
    expect(retried.status).toBe('sent');
  });
});
