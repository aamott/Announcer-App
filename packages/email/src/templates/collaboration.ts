/**
 * Collaboration email templates: invite sent, invite accepted, ownership
 * transferred. Pure functions of typed inputs. Consumed by WP-09 (Sharing).
 */
import type { Role } from '@announceit/types';
import type {
  EmailContent,
  InviteAcceptedEmailInput,
  InviteSentEmailInput,
  OwnershipTransferredEmailInput,
} from '../types.js';
import { greeting, paragraph, renderHtmlLayout } from './shared.js';

/** Human-readable label for a collaborator role, for use in email copy. */
function roleLabel(role: Role): string {
  switch (role) {
    case 'owner':
      return 'Owner';
    case 'editor':
      return 'Editor';
    case 'announcement_manager':
      return 'Announcement Manager';
    case 'viewer':
      return 'Viewer';
  }
}

/**
 * Builds the "you've been invited to collaborate" email (sent to the invitee).
 *
 * @param input - Inviter, widget, granted role, and accept URL.
 */
export function buildInviteSentEmail(input: InviteSentEmailInput): EmailContent {
  const greetingLine = 'Hi there,';
  const subject = `${input.inviterName} invited you to collaborate on AnnounceIt`;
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
  const greetingLine = greeting(input.recipientName);
  const subject = `${input.collaboratorName} accepted your AnnounceIt invitation`;
  const lead =
    `${input.collaboratorName} has accepted your invitation and is now a ${roleLabel(input.role)} ` +
    `on the "${input.widgetName}" widget.`;

  const html = renderHtmlLayout({
    heading: 'Invitation accepted',
    greetingLine,
    bodyHtml: paragraph(lead),
  });

  const text = [greetingLine, '', lead].join('\n');

  return { subject, html, text };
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
  const greetingLine = greeting(input.recipientName);
  const subject = `Ownership of "${input.widgetName}" was transferred`;

  const lead = input.isNewOwner
    ? `${input.previousOwnerName} has transferred ownership of the "${input.widgetName}" widget to you. ` +
      `You are now the owner.`
    : `Ownership of the "${input.widgetName}" widget has been transferred to ${input.newOwnerName}. ` +
      `Your role is now Editor.`;

  const html = renderHtmlLayout({
    heading: 'Ownership transferred',
    greetingLine,
    bodyHtml: paragraph(lead),
  });

  const text = [greetingLine, '', lead].join('\n');

  return { subject, html, text };
}
