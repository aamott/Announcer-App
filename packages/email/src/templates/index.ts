/**
 * Public barrel for the pure email template builders.
 *
 * Every builder is a pure function `(input) => EmailContent` and is unit-tested.
 * Import these directly when you only need rendered content (e.g. for previews);
 * use the orchestration layer (`@announceit/email`) to actually persist + send.
 */
export { buildVerificationEmail, buildPasswordResetEmail } from './account.js';
export {
  buildBudgetWarning80Email,
  buildBudgetWarning90Email,
  buildBudgetCappedEmail,
  buildPaymentFailureEmail,
} from './billing.js';
export {
  buildInviteSentEmail,
  buildInviteAcceptedEmail,
  buildInviteDeclinedEmail,
  buildInviteRevokedEmail,
  buildCollaboratorRemovedEmail,
  buildRoleChangedEmail,
  buildOwnershipTransferredEmail,
  buildOwnershipTransferRequestedEmail,
} from './collaboration.js';
export { escapeHtml, formatCents } from './shared.js';
