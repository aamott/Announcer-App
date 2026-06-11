import { describe, expect, it } from 'vitest';
import {
  buildBudgetWarning80Email,
  buildBudgetWarning90Email,
  buildInviteAcceptedEmail,
  buildInviteSentEmail,
  buildOwnershipTransferredEmail,
  buildPasswordResetEmail,
  buildPaymentFailureEmail,
  buildVerificationEmail,
} from './index.js';
import { escapeHtml, formatCents } from './shared.js';

describe('shared helpers', () => {
  it('escapes HTML-unsafe characters', () => {
    expect(escapeHtml('<script>"&\'')).toBe('&lt;script&gt;&quot;&amp;&#39;');
  });

  it('formats cents as USD', () => {
    expect(formatCents(0)).toBe('$0.00');
    expect(formatCents(500)).toBe('$5.00');
    expect(formatCents(1234)).toBe('$12.34');
  });
});

describe('account templates', () => {
  it('builds a verification email with the link in both bodies', () => {
    const url = 'https://app.example.com/verify?token=abc';
    const email = buildVerificationEmail({ displayName: 'Ada', verificationUrl: url });
    expect(email.subject).toMatch(/verify/i);
    expect(email.html).toContain('Hi Ada,');
    expect(email.html).toContain(url);
    expect(email.text).toContain(url);
  });

  it('uses a neutral greeting when no name is given', () => {
    const email = buildVerificationEmail({ verificationUrl: 'https://x/y' });
    expect(email.html).toContain('Hi there,');
  });

  it('builds a password reset email including the expiry note', () => {
    const email = buildPasswordResetEmail({
      displayName: 'Bob',
      resetUrl: 'https://app.example.com/reset?t=1',
      expiresInMinutes: 30,
    });
    expect(email.subject).toMatch(/reset/i);
    expect(email.text).toContain('30 minutes');
    expect(email.html).toContain('https://app.example.com/reset?t=1');
  });

  it('falls back to a generic expiry note when none provided', () => {
    const email = buildPasswordResetEmail({ resetUrl: 'https://x/y' });
    expect(email.text).toMatch(/expire soon/i);
  });
});

describe('billing templates', () => {
  const base = {
    displayName: 'Ada',
    spendingCapCents: 2000,
    accruedCents: 1600,
    manageBillingUrl: 'https://app.example.com/billing',
  };

  it('builds an 80% warning fixed to 80 percent', () => {
    const email = buildBudgetWarning80Email(base);
    expect(email.subject).toContain('80%');
    expect(email.html).toContain('80%');
    expect(email.text).toContain('$20.00'); // cap
    expect(email.text).toContain('$16.00'); // accrued
    expect(email.text).toContain(base.manageBillingUrl);
  });

  it('builds a 90% warning fixed to 90 percent', () => {
    const email = buildBudgetWarning90Email(base);
    expect(email.subject).toContain('90%');
    expect(email.html).toContain('90%');
  });

  it('builds a payment failure email with reason', () => {
    const email = buildPaymentFailureEmail({
      displayName: 'Ada',
      amountCents: 999,
      manageBillingUrl: 'https://app.example.com/billing',
      reason: 'card_declined',
    });
    expect(email.subject).toMatch(/payment failed/i);
    expect(email.text).toContain('$9.99');
    expect(email.text).toContain('card_declined');
  });

  it('omits the reason line when no reason is provided', () => {
    const email = buildPaymentFailureEmail({
      amountCents: 100,
      manageBillingUrl: 'https://app.example.com/billing',
    });
    expect(email.text).not.toMatch(/Reason:/);
  });
});

describe('collaboration templates', () => {
  it('builds an invite-sent email with role label and accept link', () => {
    const email = buildInviteSentEmail({
      inviterName: 'Ada',
      widgetName: 'Launch Notes',
      role: 'announcement_manager',
      acceptUrl: 'https://app.example.com/invite/xyz',
    });
    expect(email.subject).toContain('Ada');
    expect(email.html).toContain('Announcement Manager');
    expect(email.html).toContain('Launch Notes');
    expect(email.text).toContain('https://app.example.com/invite/xyz');
  });

  it('escapes untrusted widget names in the HTML body', () => {
    const email = buildInviteSentEmail({
      inviterName: 'Ada',
      widgetName: '<b>x</b>',
      role: 'viewer',
      acceptUrl: 'https://x/y',
    });
    expect(email.html).not.toContain('<b>x</b>');
    expect(email.html).toContain('&lt;b&gt;x&lt;/b&gt;');
  });

  it('builds an invite-accepted email', () => {
    const email = buildInviteAcceptedEmail({
      recipientName: 'Owner',
      collaboratorName: 'Bob',
      widgetName: 'Launch Notes',
      role: 'editor',
    });
    expect(email.subject).toContain('Bob');
    expect(email.html).toContain('Editor');
  });

  it('frames ownership transfer differently for the new owner', () => {
    const newOwner = buildOwnershipTransferredEmail({
      recipientName: 'Bob',
      widgetName: 'Launch Notes',
      newOwnerName: 'Bob',
      previousOwnerName: 'Ada',
      isNewOwner: true,
    });
    expect(newOwner.text).toMatch(/now the owner/i);

    const priorOwner = buildOwnershipTransferredEmail({
      recipientName: 'Ada',
      widgetName: 'Launch Notes',
      newOwnerName: 'Bob',
      previousOwnerName: 'Ada',
      isNewOwner: false,
    });
    expect(priorOwner.text).toMatch(/now Editor/i);
  });
});
