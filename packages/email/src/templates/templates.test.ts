import { describe, expect, it } from 'vitest';
import {
  buildBudgetWarning80Email,
  buildBudgetWarning90Email,
  buildCollaboratorRemovedEmail,
  buildInviteAcceptedEmail,
  buildInviteDeclinedEmail,
  buildInviteRevokedEmail,
  buildInviteSentEmail,
  buildOwnershipTransferredEmail,
  buildPasswordResetEmail,
  buildPaymentFailureEmail,
  buildRoleChangedEmail,
  buildVerificationEmail,
} from './index.js';
import { assertSafeCtaUrl, escapeHtml, formatCents, renderHtmlLayout } from './shared.js';

describe('shared helpers', () => {
  it('escapes HTML-unsafe characters', () => {
    expect(escapeHtml('<script>"&\'')).toBe('&lt;script&gt;&quot;&amp;&#39;');
  });

  it('formats cents as USD', () => {
    expect(formatCents(0)).toBe('$0.00');
    expect(formatCents(500)).toBe('$5.00');
    expect(formatCents(1234)).toBe('$12.34');
  });

  it('renders a valid https CTA URL into the button href', () => {
    const html = renderHtmlLayout({
      heading: 'Hi',
      greetingLine: 'Hi there,',
      bodyHtml: '<p>body</p>',
      cta: { label: 'Open', url: 'https://app.example.com/path?q=1' },
    });
    expect(html).toContain('href="https://app.example.com/path?q=1"');
  });

  it('rejects javascript: and data: CTA URLs instead of rendering them', () => {
    const base = { heading: 'Hi', greetingLine: 'Hi there,', bodyHtml: '<p>body</p>' };
    for (const url of ['javascript:alert(1)', 'data:text/html,<script>1</script>', 'vbscript:x']) {
      expect(() => renderHtmlLayout({ ...base, cta: { label: 'Open', url } })).toThrow(
        /scheme must be http: or https:/,
      );
    }
  });

  it('rejects relative and malformed CTA URLs', () => {
    for (const url of ['/relative/path', 'not a url', '']) {
      expect(() => assertSafeCtaUrl(url)).toThrow(/absolute http\(s\) URL/);
    }
  });

  it('passes http: and https: URLs through unchanged', () => {
    expect(assertSafeCtaUrl('https://x.example.com/a')).toBe('https://x.example.com/a');
    expect(assertSafeCtaUrl('http://localhost:3000/a')).toBe('http://localhost:3000/a');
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

  it('builds a token invitation email with review details and safe-ignore guidance', () => {
    const email = buildInviteSentEmail({
      inviterName: 'Ada',
      inviterEmail: 'ada@example.com',
      widgetName: 'Launch Notes',
      role: 'editor',
      reviewUrl: 'https://app.example.com/widgets/invitations',
      expiresAt: '2030-01-05T00:00:00.000Z',
    });

    expect(email.html).toContain('Review invitation');
    expect(email.html).toContain('ada@example.com');
    expect(email.html).toContain('Can edit announcements, design, and widget settings.');
    expect(email.html).toContain('Cannot manage people or transfer ownership.');
    expect(email.html).toContain('custom CSS');
    expect(email.text).toContain('January 5, 2030');
    expect(email.text).toContain('safely ignore this email');
    expect(email.text).toContain('https://app.example.com/widgets/invitations');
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

  it('builds a collaborator-removed email naming the widget, remover, and ended access', () => {
    const email = buildCollaboratorRemovedEmail({
      recipientName: 'Bob',
      widgetName: 'Launch Notes',
      removedByName: 'Ada',
      role: 'editor',
    });
    expect(email.subject).toContain('Launch Notes');
    expect(email.subject).toMatch(/access/i);
    expect(email.text).toContain('Ada has removed you');
    expect(email.text).toContain('Editor');
    expect(email.text).toMatch(/no longer open or work with/i);
    expect(email.html).toContain('Launch Notes');
  });

  it('escapes untrusted names in the collaborator-removed HTML body', () => {
    const email = buildCollaboratorRemovedEmail({
      widgetName: '<script>alert(1)</script>',
      removedByName: 'Ada',
      role: 'viewer',
    });
    expect(email.html).not.toContain('<script>alert(1)</script>');
    expect(email.html).toContain('&lt;script&gt;');
  });

  it('builds a role-changed email with old→new roles and plain capability language', () => {
    const email = buildRoleChangedEmail({
      recipientName: 'Bob',
      widgetName: 'Launch Notes',
      changedByName: 'Ada',
      oldRole: 'viewer',
      newRole: 'announcement_manager',
    });
    expect(email.subject).toContain('Launch Notes');
    expect(email.text).toMatch(/from Viewer to Announcement Manager/);
    // Plain capability language incl. the exclusion, shared with the dashboard.
    expect(email.text).toContain('Can manage announcements');
    expect(email.text).toContain('Can create, edit, and delete announcements.');
    expect(email.text).toContain('Cannot change design, settings, or people.');
  });

  it('includes the custom-CSS warning when the new role is editor', () => {
    const email = buildRoleChangedEmail({
      widgetName: 'Launch Notes',
      changedByName: 'Ada',
      oldRole: 'announcement_manager',
      newRole: 'editor',
    });
    expect(email.text).toMatch(/custom CSS/i);
    expect(email.html).toMatch(/custom CSS/i);
    expect(email.text).toContain('Cannot manage people or transfer ownership.');

    const viewerEmail = buildRoleChangedEmail({
      widgetName: 'Launch Notes',
      changedByName: 'Ada',
      oldRole: 'editor',
      newRole: 'viewer',
    });
    expect(viewerEmail.text).not.toMatch(/custom CSS/i);
  });

  it('builds an invite-declined email for the owner with the seat-freed note', () => {
    const email = buildInviteDeclinedEmail({
      recipientName: 'Ada',
      inviteeEmail: 'jo@example.com',
      widgetName: 'Launch Notes',
      role: 'viewer',
    });
    expect(email.subject).toContain('jo@example.com');
    expect(email.subject).toMatch(/declined/i);
    expect(email.text).toContain('Launch Notes');
    expect(email.text).toMatch(/seat is free/i);
  });

  it('builds an invite-revoked email for the invitee with a no-action note', () => {
    const email = buildInviteRevokedEmail({
      widgetName: 'Launch Notes',
      revokedByName: 'Ada',
    });
    expect(email.subject).toMatch(/withdrawn/i);
    expect(email.text).toContain('Ada has withdrawn your invitation');
    expect(email.text).toMatch(/no action is needed/i);
    // Accountless invitees have no display name: neutral greeting.
    expect(email.text).toContain('Hi there,');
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
