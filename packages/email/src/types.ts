/**
 * Shared types for the AnnounceIt email package (`@announceit/email`).
 *
 * This package is SERVER-ONLY. Templates are pure functions of typed inputs;
 * the transport + orchestration perform I/O (Resend + Supabase) and must run in
 * a trusted server context (Cloudflare Worker / server job), never the browser.
 *
 * Source of truth for the notification catalogue: `plan docs/09_EMAIL_AND_NOTIFICATIONS.MD`.
 */
import type { NotificationStatus, Role } from '@announceit/types';

/**
 * Stable identifier for each Phase 1 email notification. Persisted to the
 * `notifications.kind` column so delivery is logged and auditable. The string
 * values are part of the contract other work packages depend on — do not rename.
 */
export type EmailKind =
  | 'account.verification'
  | 'account.password_reset'
  | 'billing.budget_warning_80'
  | 'billing.budget_warning_90'
  | 'billing.payment_failure'
  | 'collaboration.invite_sent'
  | 'collaboration.invite_accepted'
  | 'collaboration.ownership_transferred';

/** The rendered output of a template builder: a complete, sendable email body. */
export interface EmailContent {
  /** Subject line (plain text). */
  readonly subject: string;
  /** HTML body. */
  readonly html: string;
  /** Plain-text fallback body (for clients that do not render HTML). */
  readonly text: string;
}

/** A message handed to a transport for delivery. */
export interface OutboundEmail {
  /** Recipient email address. */
  readonly to: string;
  readonly subject: string;
  readonly html: string;
  readonly text: string;
  /**
   * Sender address. Optional: when omitted the transport supplies its configured
   * default (`EMAIL_FROM`).
   */
  readonly from?: string;
}

/** Outcome of a transport delivery attempt. */
export interface EmailDeliveryResult {
  /** Provider message id when available (e.g. Resend's email id), else `null`. */
  readonly id: string | null;
  /** Which transport handled the message. */
  readonly provider: 'resend' | 'noop';
}

/**
 * Raised when the transport is asked to send but is not configured (e.g. a
 * `ResendTransport` constructed without an API key or from-address). Callers can
 * catch this to decide whether a missing config is fatal or a soft no-op.
 */
export class EmailConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'EmailConfigError';
  }
}

/** Raised when a delivery attempt fails. Carries the provider status if known. */
export class EmailSendError extends Error {
  /** Provider HTTP status code, when the failure originated from an API call. */
  readonly status: number | undefined;

  constructor(message: string, status?: number) {
    super(message);
    this.name = 'EmailSendError';
    this.status = status;
  }
}

// ---------------------------------------------------------------------------
// Template input shapes (pure inputs — no I/O, no secrets).
// ---------------------------------------------------------------------------

/** Input for the account email-verification template. */
export interface VerificationEmailInput {
  /** Recipient's display name; falls back to a neutral greeting when absent. */
  readonly displayName?: string;
  /** Absolute URL the recipient clicks to verify their email. */
  readonly verificationUrl: string;
}

/** Input for the password-reset template. */
export interface PasswordResetEmailInput {
  readonly displayName?: string;
  /** Absolute URL the recipient clicks to reset their password. */
  readonly resetUrl: string;
  /** Link validity window in minutes (informational copy). */
  readonly expiresInMinutes?: number;
}

/** Input shared by the 80%/90% spending-cap warning templates. */
export interface BudgetWarningEmailInput {
  readonly displayName?: string;
  /** Percentage of the spending cap consumed (e.g. 80 or 90). */
  readonly usedPercent: number;
  /** The user's configured spending cap, in whole cents. */
  readonly spendingCapCents: number;
  /** Spend accrued so far this period, in whole cents. */
  readonly accruedCents: number;
  /** Absolute URL to the dashboard Billing page. */
  readonly manageBillingUrl: string;
}

/** Input for the payment-failure template. */
export interface PaymentFailureEmailInput {
  readonly displayName?: string;
  /** Amount that failed to charge, in whole cents. */
  readonly amountCents: number;
  /** Absolute URL to the dashboard Billing page to update payment details. */
  readonly manageBillingUrl: string;
  /** Optional provider-supplied reason for the failure. */
  readonly reason?: string;
}

/** Input for the "you've been invited to collaborate" template. */
export interface InviteSentEmailInput {
  /** Name of the person who sent the invite. */
  readonly inviterName: string;
  /** Name of the widget the invitee is being added to. */
  readonly widgetName: string;
  /** Role the invitee is being granted. */
  readonly role: Role;
  /** Absolute URL to accept the invitation. */
  readonly acceptUrl: string;
}

/** Input for the "your invite was accepted" template (sent to the inviter/owner). */
export interface InviteAcceptedEmailInput {
  /** Recipient (owner/inviter) display name. */
  readonly recipientName?: string;
  /** Name of the collaborator who accepted. */
  readonly collaboratorName: string;
  readonly widgetName: string;
  readonly role: Role;
}

/** Input for the ownership-transfer notification. */
export interface OwnershipTransferredEmailInput {
  readonly recipientName?: string;
  readonly widgetName: string;
  /** Display name of the user who is now the owner. */
  readonly newOwnerName: string;
  /** Display name of the previous owner (demoted to editor). */
  readonly previousOwnerName: string;
  /**
   * Whether the recipient is the NEW owner. Controls the framing of the copy
   * ("you are now the owner" vs "ownership has been transferred").
   */
  readonly isNewOwner: boolean;
}

export type { NotificationStatus };
