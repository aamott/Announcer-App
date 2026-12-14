/**
 * High-level email service (SERVER-ONLY) — the primary surface other work
 * packages consume.
 *
 * Each method renders the matching template (pure) and then persists + sends it
 * via the orchestration. This is the recommended entry point for WP-06 (Auth),
 * WP-09 (Sharing), and WP-11 (Billing); they should depend on this interface
 * rather than the transport/store/template internals.
 */
import type {
  BudgetWarningEmailInput,
  CollaboratorRemovedEmailInput,
  EmailContent,
  EmailKind,
  InviteAcceptedEmailInput,
  InviteDeclinedEmailInput,
  InviteRevokedEmailInput,
  InviteSentEmailInput,
  OwnershipTransferredEmailInput,
  PasswordResetEmailInput,
  PaymentFailureEmailInput,
  RoleChangedEmailInput,
  VerificationEmailInput,
} from './types.js';
import {
  buildBudgetWarning80Email,
  buildBudgetWarning90Email,
  buildBudgetCappedEmail,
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
} from './templates/index.js';
import {
  retryNotification,
  sendNotification,
  type NotificationDeps,
  type SendNotificationResult,
} from './orchestrator.js';

/** Routing + bookkeeping fields every send shares. */
export interface DeliveryEnvelope {
  /**
   * Account the notification belongs to (`notifications.user_id`), or `null`
   * when the recipient has no account (invitation lifecycle emails). The
   * delivery address (`to`) is always persisted as `recipient_email`.
   */
  readonly userId: string | null;
  /** Recipient email address. */
  readonly to: string;
  /** Optional idempotency key to dedupe retries/double-fires. */
  readonly idempotencyKey?: string;
  /** Extra audit metadata persisted with the notification. */
  readonly metadata?: Record<string, unknown>;
}

/** A request combines delivery routing with a template's typed input. */
export type Request<TInput> = DeliveryEnvelope & TInput;

/** The 80%/90% warning requests omit `usedPercent` (the method fixes it). */
type BudgetWarningRequest = Request<Omit<BudgetWarningEmailInput, 'usedPercent'>>;

/**
 * Typed facade over the email orchestration. Construct with {@link createEmailService}.
 */
export interface EmailService {
  sendVerification(req: Request<VerificationEmailInput>): Promise<SendNotificationResult>;
  sendPasswordReset(req: Request<PasswordResetEmailInput>): Promise<SendNotificationResult>;
  sendBudgetWarning80(req: BudgetWarningRequest): Promise<SendNotificationResult>;
  sendBudgetWarning90(req: BudgetWarningRequest): Promise<SendNotificationResult>;
  sendBudgetCapped(req: BudgetWarningRequest): Promise<SendNotificationResult>;
  sendPaymentFailure(req: Request<PaymentFailureEmailInput>): Promise<SendNotificationResult>;
  sendInviteSent(req: Request<InviteSentEmailInput>): Promise<SendNotificationResult>;
  sendInviteAccepted(req: Request<InviteAcceptedEmailInput>): Promise<SendNotificationResult>;
  sendInviteDeclined(req: Request<InviteDeclinedEmailInput>): Promise<SendNotificationResult>;
  sendInviteRevoked(req: Request<InviteRevokedEmailInput>): Promise<SendNotificationResult>;
  sendCollaboratorRemoved(
    req: Request<CollaboratorRemovedEmailInput>,
  ): Promise<SendNotificationResult>;
  sendRoleChanged(req: Request<RoleChangedEmailInput>): Promise<SendNotificationResult>;
  sendOwnershipTransferred(
    req: Request<OwnershipTransferredEmailInput>,
  ): Promise<SendNotificationResult>;
  /** Retries a persisted notification by id (for background retry jobs). */
  retry(notificationId: string): Promise<SendNotificationResult>;
}

/** Pulls the shared envelope fields out of a request object. */
function envelope(req: DeliveryEnvelope): DeliveryEnvelope {
  const base: DeliveryEnvelope = { userId: req.userId, to: req.to };
  return {
    ...base,
    ...(req.idempotencyKey !== undefined ? { idempotencyKey: req.idempotencyKey } : {}),
    ...(req.metadata !== undefined ? { metadata: req.metadata } : {}),
  };
}

/**
 * Creates the {@link EmailService} bound to the given store + transport.
 *
 * @param deps - Injected notification store, transport, and optional logger.
 * @returns A typed service exposing one method per Phase 1 notification.
 */
export function createEmailService(deps: NotificationDeps): EmailService {
  const send =
    <TInput>(kind: EmailKind, build: (input: TInput) => EmailContent) =>
    (req: Request<TInput>): Promise<SendNotificationResult> =>
      sendNotification(deps, { ...envelope(req), kind, content: build(req) });

  return {
    sendVerification: send('account.verification', buildVerificationEmail),
    sendPasswordReset: send('account.password_reset', buildPasswordResetEmail),
    sendBudgetWarning80: send('billing.budget_warning_80', buildBudgetWarning80Email),
    sendBudgetWarning90: send('billing.budget_warning_90', buildBudgetWarning90Email),
    sendBudgetCapped: send('billing.budget_capped', buildBudgetCappedEmail),
    sendPaymentFailure: send('billing.payment_failure', buildPaymentFailureEmail),
    sendInviteSent: send('collaboration.invite_sent', buildInviteSentEmail),
    sendInviteAccepted: send('collaboration.invite_accepted', buildInviteAcceptedEmail),
    sendInviteDeclined: send('collaboration.invite_declined', buildInviteDeclinedEmail),
    sendInviteRevoked: send('collaboration.invite_revoked', buildInviteRevokedEmail),
    sendCollaboratorRemoved: send(
      'collaboration.collaborator_removed',
      buildCollaboratorRemovedEmail,
    ),
    sendRoleChanged: send('collaboration.role_changed', buildRoleChangedEmail),
    sendOwnershipTransferred: send(
      'collaboration.ownership_transferred',
      buildOwnershipTransferredEmail,
    ),
    retry(notificationId) {
      return retryNotification(deps, notificationId);
    },
  };
}
