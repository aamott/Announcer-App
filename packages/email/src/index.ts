/**
 * Public entry point for `@announceit/email` (SERVER-ONLY).
 *
 * Resend-backed transactional email + notification persistence for AnnounceIt
 * Phase 1 (09_EMAIL_AND_NOTIFICATIONS.MD). Other work packages should depend on
 * {@link createEmailService} for the typed, per-notification surface.
 *
 * NEVER import this package into a browser bundle: it reads the Resend API key
 * and the Supabase service-role key.
 */

// Types, template inputs, and typed errors.
export type {
  EmailKind,
  EmailContent,
  OutboundEmail,
  EmailDeliveryResult,
  VerificationEmailInput,
  PasswordResetEmailInput,
  BudgetWarningEmailInput,
  PaymentFailureEmailInput,
  InviteSentEmailInput,
  InviteAcceptedEmailInput,
  InviteDeclinedEmailInput,
  InviteRevokedEmailInput,
  CollaboratorRemovedEmailInput,
  RoleChangedEmailInput,
  OwnershipTransferredEmailInput,
} from './types.js';
export { EmailConfigError, EmailSendError } from './types.js';

// Pure template builders.
export {
  buildVerificationEmail,
  buildPasswordResetEmail,
  buildBudgetWarning80Email,
  buildBudgetWarning90Email,
  buildPaymentFailureEmail,
  buildInviteSentEmail,
  buildInviteAcceptedEmail,
  buildInviteDeclinedEmail,
  buildInviteRevokedEmail,
  buildCollaboratorRemovedEmail,
  buildRoleChangedEmail,
  buildOwnershipTransferredEmail,
  buildOwnershipTransferRequestedEmail,
  escapeHtml,
  formatCents,
} from './templates/index.js';

// Transport layer.
export type { EmailTransport, FetchLike, ResendTransportConfig, EmailEnv } from './transport.js';
export {
  ResendTransport,
  NoopTransport,
  transportFromEnv,
  isEmailConfigured,
} from './transport.js';

// Notification persistence.
export type {
  NotificationStore,
  NotificationRecord,
  NotificationRow,
  CreateNotificationInput,
  SupabaseStoreConfig,
} from './store.js';
export { SupabaseNotificationStore, mapNotificationRow } from './store.js';

// Orchestration.
export type {
  NotificationDeps,
  Logger,
  SendNotificationParams,
  SendNotificationResult,
} from './orchestrator.js';
export {
  deliverReservedNotification,
  prepareEmailNotification,
  sendNotification,
  retryDueNotifications,
  retryNotification,
} from './orchestrator.js';

// High-level service (recommended consumer surface).
export type { EmailService, DeliveryEnvelope, Request } from './service.js';
export { createEmailService } from './service.js';
