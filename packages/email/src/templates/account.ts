/**
 * Account lifecycle email templates: email verification and password reset.
 *
 * Pure functions of typed inputs — see `../types.ts`. Consumed by WP-06 (Auth).
 */
import type { EmailContent, PasswordResetEmailInput, VerificationEmailInput } from '../types.js';
import { greeting, paragraph, renderHtmlLayout } from './shared.js';

/**
 * Builds the email-verification message.
 *
 * @param input - Recipient name (optional) and the verification URL.
 * @returns Subject + HTML + text bodies.
 */
export function buildVerificationEmail(input: VerificationEmailInput): EmailContent {
  const greetingLine = greeting(input.displayName);
  const subject = 'Verify your AnnounceIt email address';
  const lead =
    'Thanks for signing up for AnnounceIt. Please confirm your email address to activate your account.';
  const fallback = 'If the button does not work, copy and paste this link into your browser:';

  const html = renderHtmlLayout({
    heading: 'Confirm your email',
    greetingLine,
    bodyHtml: `${paragraph(lead)}${paragraph(fallback)}${paragraph(input.verificationUrl)}`,
    cta: { label: 'Verify email', url: input.verificationUrl },
  });

  const text = [
    greetingLine,
    '',
    lead,
    '',
    'Verify your email:',
    input.verificationUrl,
    '',
    'If you did not create an AnnounceIt account, you can ignore this email.',
  ].join('\n');

  return { subject, html, text };
}

/**
 * Builds the password-reset message.
 *
 * @param input - Recipient name (optional), the reset URL, and optional expiry.
 * @returns Subject + HTML + text bodies.
 */
export function buildPasswordResetEmail(input: PasswordResetEmailInput): EmailContent {
  const greetingLine = greeting(input.displayName);
  const subject = 'Reset your AnnounceIt password';
  const expiryNote =
    input.expiresInMinutes !== undefined
      ? `This link expires in ${input.expiresInMinutes} minutes.`
      : 'This link will expire soon for your security.';
  const lead =
    'We received a request to reset your AnnounceIt password. Click the button below to choose a new one.';
  const ignore = 'If you did not request a password reset, you can safely ignore this email.';

  const html = renderHtmlLayout({
    heading: 'Reset your password',
    greetingLine,
    bodyHtml: `${paragraph(lead)}${paragraph(expiryNote)}${paragraph(ignore)}`,
    cta: { label: 'Reset password', url: input.resetUrl },
  });

  const text = [
    greetingLine,
    '',
    lead,
    '',
    'Reset your password:',
    input.resetUrl,
    '',
    expiryNote,
    ignore,
  ].join('\n');

  return { subject, html, text };
}
