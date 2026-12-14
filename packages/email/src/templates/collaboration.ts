/**
 * Collaboration email templates: invite sent/accepted/declined/revoked,
 * collaborator removed, role changed, ownership transferred. Pure functions of
 * typed inputs. Consumed by WP-09 (Sharing).
 *
 * Role copy (names, capability/exclusion sentences, power-path warnings) comes
 * from `@announceit/permissions` — the single source shared with the dashboard
 * — so invite/role emails never fork the customer-facing role language.
 */
import type { Role } from '@announceit/types';
import { ROLE_PRESENTATION } from '@announceit/permissions';
import type {
  CollaboratorRemovedEmailInput,
  EmailContent,
  InviteAcceptedEmailInput,
  InviteDeclinedEmailInput,
  InviteRevokedEmailInput,
  InviteSentEmailInput,
  OwnershipTransferredEmailInput,
  RoleChangedEmailInput,
} from '../types.js';
import { greeting, paragraph, renderHtmlLayout } from './shared.js';

/** Human-readable name for a collaborator role, for use in email copy. */
function roleLabel(role: Role): string {
  return ROLE_PRESENTATION[role].name;
}

/** Builds a plain-paragraph collaboration email (matching HTML + text bodies). */
function buildCollaborationEmail(
  subject: string,
  heading: string,
  greetingLine: string,
  paragraphs: readonly string[],
): EmailContent {
  return {
    subject,
    html: renderHtmlLayout({
      heading,
      greetingLine,
      bodyHtml: paragraphs.map(paragraph).join(''),
    }),
    text: [greetingLine, ...paragraphs.flatMap((p) => ['', p])].join('\n'),
  };
}

/**
 * Builds the "you've been invited to collaborate" email (sent to the invitee).
 *
 * @param input - Inviter, widget, granted role, and accept URL.
 */
export function buildInviteSentEmail(input: InviteSentEmailInput): EmailContent {
  const greetingLine = 'Hi there,';
  const subject = `${input.inviterName} invited you to collaborate on AnnounceIt`;
  const presentation = ROLE_PRESENTATION[input.role];

  if (input.reviewUrl !== undefined) {
    const expiresAt = new Date(input.expiresAt);
    if (Number.isNaN(expiresAt.getTime())) {
      throw new Error('Invitation expiry must be a valid ISO timestamp.');
    }
    const expiry = new Intl.DateTimeFormat('en-US', {
      dateStyle: 'long',
      timeStyle: 'short',
      timeZone: 'UTC',
    }).format(expiresAt);
    const lead =
      `${input.inviterName} (${input.inviterEmail}) invited you to collaborate on the ` +
      `"${input.widgetName}" widget as a ${presentation.name}.`;
    const roleDetails = `${presentation.name}: ${presentation.description}`;
    const paragraphs = [
      lead,
      roleDetails,
      ...(presentation.warning ? [presentation.warning] : []),
      `This invitation expires ${expiry} UTC.`,
      'If you were not expecting this invitation, you can safely ignore this email.',
    ];
    const html = renderHtmlLayout({
      heading: 'You have a collaboration invite',
      greetingLine,
      bodyHtml: paragraphs.map(paragraph).join(''),
      cta: { label: 'Review invitation', url: input.reviewUrl },
    });
    const text = [
      greetingLine,
      '',
      ...paragraphs.flatMap((line) => ['', line]),
      '',
      'Review invitation:',
      input.reviewUrl,
    ].join('\n');
    return { subject, html, text };
  }

  const lead =
    `${input.inviterName} has invited you to collaborate on the "${input.widgetName}" widget ` +
    `as a ${roleLabel(input.role)}.`;
  const note = 'The invitation becomes active once you accept it.';

  const html = renderHtmlLayout({
    heading: 'You have a collaboration invite',
    greetingLine,
    bodyHtml: `${paragraph(lead)}${paragraph(note)}`,
    cta: { label: 'Accept invitation', url: input.acceptUrl },
  });

  const text = [
    greetingLine,
    '',
    lead,
    '',
    note,
    '',
    'Accept your invitation:',
    input.acceptUrl,
  ].join('\n');

  return { subject, html, text };
}

/**
 * Builds the "your invite was accepted" email (sent to the inviter/owner).
 *
 * @param input - Recipient name, collaborator name, widget, and role.
 */
export function buildInviteAcceptedEmail(input: InviteAcceptedEmailInput): EmailContent {
  const lead =
    `${input.collaboratorName} has accepted your invitation and is now a ${roleLabel(input.role)} ` +
    `on the "${input.widgetName}" widget.`;
  return buildCollaborationEmail(
    `${input.collaboratorName} accepted your AnnounceIt invitation`,
    'Invitation accepted',
    greeting(input.recipientName),
    [lead],
  );
}

/**
 * Builds the ownership-transfer notification.
 *
 * The copy is framed differently depending on whether the recipient is the new
 * owner (gained ownership) or the previous owner (demoted to editor).
 *
 * @param input - Widget + the new/previous owner names and the recipient's role.
 */
export function buildOwnershipTransferredEmail(
  input: OwnershipTransferredEmailInput,
): EmailContent {
  const lead = input.isNewOwner
    ? `${input.previousOwnerName} has transferred ownership of the "${input.widgetName}" widget to you. ` +
      `You are now the owner.`
    : `Ownership of the "${input.widgetName}" widget has been transferred to ${input.newOwnerName}. ` +
      `Your role is now Editor.`;
  return buildCollaborationEmail(
    `Ownership of "${input.widgetName}" was transferred`,
    'Ownership transferred',
    greeting(input.recipientName),
    [lead],
  );
}

/**
 * Builds the "you have been removed" email (sent to the removed member).
 *
 * Only sent for ACTIVE memberships — a pending invitee who never had access is
 * never told they were "removed" (their lifecycle is the invitation flow's).
 *
 * @param input - Widget, the remover's name, and the role the member held.
 */
export function buildCollaboratorRemovedEmail(input: CollaboratorRemovedEmailInput): EmailContent {
  const lead =
    `${input.removedByName} has removed you from the "${input.widgetName}" widget. ` +
    `Your access as ${roleLabel(input.role)} has ended — you can no longer open or work with this widget.`;
  const note = 'If you think this was a mistake, contact the widget owner.';
  return buildCollaborationEmail(
    `Your access to "${input.widgetName}" has ended`,
    'Access removed',
    greeting(input.recipientName),
    [lead, note],
  );
}

/**
 * Builds the role-changed email (sent to the affected active member).
 *
 * The copy states the old and new roles, then explains the NEW role in the
 * shared plain capability language (capability sentence + exclusion), including
 * the editor custom-CSS power-path warning when the new role carries it.
 *
 * @param input - Widget, changer, and the before/after roles.
 */
export function buildRoleChangedEmail(input: RoleChangedEmailInput): EmailContent {
  const presentation = ROLE_PRESENTATION[input.newRole];
  const lead =
    `${input.changedByName} changed your role on the "${input.widgetName}" widget ` +
    `from ${roleLabel(input.oldRole)} to ${roleLabel(input.newRole)}.`;
  const capabilities = `Your new role — ${presentation.label}: ${presentation.description}`;
  const paragraphs = [lead, capabilities];
  if (presentation.warning) paragraphs.push(presentation.warning);

  return buildCollaborationEmail(
    `Your role on "${input.widgetName}" changed`,
    'Role changed',
    greeting(input.recipientName),
    paragraphs,
  );
}

/**
 * Builds the invite-declined email (sent to the CURRENT widget owner — never
 * blindly the original inviter, per the recipient rule in plans/features/email.md).
 *
 * @param input - Invitee email, widget, and the role the invitation offered.
 */
export function buildInviteDeclinedEmail(input: InviteDeclinedEmailInput): EmailContent {
  const lead =
    `${input.inviteeEmail} has declined the invitation to collaborate on the ` +
    `"${input.widgetName}" widget as ${roleLabel(input.role)}.`;
  const note = 'The collaborator seat is free — you can invite someone else at any time.';
  return buildCollaborationEmail(
    `${input.inviteeEmail} declined your invitation`,
    'Invitation declined',
    greeting(input.recipientName),
    [lead, note],
  );
}

/**
 * Builds the invite-revoked email (sent to the invitee, who may have no account).
 *
 * @param input - Widget and the name of the owner who withdrew the invitation.
 */
export function buildInviteRevokedEmail(input: InviteRevokedEmailInput): EmailContent {
  const lead =
    `${input.revokedByName} has withdrawn your invitation to collaborate on the ` +
    `"${input.widgetName}" widget.`;
  const note = 'No action is needed — the invitation no longer grants access.';
  return buildCollaborationEmail(
    `Your invitation to "${input.widgetName}" was withdrawn`,
    'Invitation withdrawn',
    greeting(input.recipientName),
    [lead, note],
  );
}

export function buildOwnershipTransferRequestedEmail(
  widgetName: string,
  ownerName: string,
  reviewUrl: string,
): EmailContent {
  const subject = `Review the ownership transfer for ${widgetName}`;
  const body = `${ownerName} asked you to take ownership of "${widgetName}". Accepting gives you full control and moves future usage billing to your account.`;
  return {
    subject,
    html: renderHtmlLayout({
      heading: 'Review ownership transfer',
      greetingLine: 'Hi there,',
      bodyHtml: paragraph(body),
      cta: { label: 'Review ownership transfer', url: reviewUrl },
    }),
    text: `${body}

Review the request: ${reviewUrl}`,
  };
}
