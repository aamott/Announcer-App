/**
 * Developer handoff for widget installation.
 *
 * There is deliberately no backend endpoint for sending install instructions:
 * the handoff is a `mailto:` URL with a prefilled subject and body containing
 * the embed snippet plus install steps. The owner's mail client composes the
 * message, so the recipient address is never inventoried by the platform and
 * no server-side email is pretended.
 *
 * Pure string construction — no React/DOM — shared by the settings Install
 * section (platform-neutral) and guided setup (platform-tailored, recipient,
 * note, and resumable setup link).
 */
import { buildEmbedSnippet } from './embed.js';
import { formatPlatformStepsPlain, type SetupPlatform } from './guidedSetupPlatforms.js';

export interface DeveloperHandoffInput {
  readonly widgetId: string;
  readonly widgetName: string;
  /** Optional recipient for guided setup's prefilled draft; omitted in settings. */
  readonly recipientEmail?: string;
  /** Optional owner note appended to the guided-setup draft. */
  readonly note?: string;
  /** Optional platform whose numbered concrete steps replace the generic summary. */
  readonly platform?: SetupPlatform;
  /** Optional dashboard setup URL included in guided-setup handoff. */
  readonly setupUrl?: string;
}

/** Plain-language install steps shared by the platform-neutral handoff body. */
const INSTALL_STEPS = [
  '1. Copy the embed code below.',
  '2. Paste it into the page HTML where the announcements should appear. In WordPress use a Custom HTML block; in Webflow an Embed element; in Squarespace a Code Block; for plain HTML paste it directly.',
  '3. Save or publish the page, then visit it. AnnounceIt verifies the embed automatically the first time a browser loads it.',
] as const;

const HONEST_VERIFICATION_NOTE =
  'AnnounceIt verifies setup when the runtime first serves the active widget to a browser-originated embed request. That verifies the serve path; it does not prove installation in a particular location or successful client-side rendering.';

/**
 * Builds a `mailto:` URL with a prefilled developer-handoff message.
 *
 * @returns The `mailto:` href. When no recipient is supplied, the sender picks
 *   the developer's address in their own mail client.
 */
export function buildDeveloperHandoffMailto({
  widgetId,
  widgetName,
  recipientEmail = '',
  note = '',
  platform,
  setupUrl,
}: DeveloperHandoffInput): string {
  const subject = `Install the "${widgetName}" widget on our website`;
  const trimmedNote = note.trim();
  const body = [
    'Hi,',
    '',
    `Could you install our AnnounceIt widget "${widgetName}" on the website? It takes a few minutes:`,
    '',
    ...(platform ? [`Website platform: ${platform.name}`, ''] : []),
    ...(platform ? formatPlatformStepsPlain(platform).split('\n') : INSTALL_STEPS),
    '',
    'Embed code:',
    '',
    buildEmbedSnippet(widgetId),
    '',
    HONEST_VERIFICATION_NOTE,
    ...(setupUrl ? ['', `Setup status: ${setupUrl}`] : []),
    ...(trimmedNote ? ['', `Note from the site owner: ${trimmedNote}`] : []),
    '',
    'Thanks!',
  ].join('\n');
  const recipient = recipientEmail.trim();
  return `mailto:${encodeURIComponent(recipient)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
