/**
 * Platform-specific guided-setup instructions.
 *
 * This module is the single copy source for the guided setup flow, the concise
 * overview-checklist guidance, and the developer-handoff email. Keep the steps
 * concrete and ordered; exactly one step in each platform sequence carries the
 * embed paste action so the snippet appears at the moment it is needed.
 */

export type SetupPlatformId =
  | 'wordpress'
  | 'squarespace'
  | 'wix'
  | 'webflow'
  | 'shopify'
  | 'html'
  | 'other';

export interface PlatformInstallStep {
  readonly title: string;
  readonly body: string;
  /** True only for the step where the customer pastes the embed snippet. */
  readonly pasteEmbed: boolean;
  /** Short placement pitfall shown directly under the paste step. */
  readonly caution?: string;
}

export interface SetupPlatform {
  readonly id: SetupPlatformId;
  readonly name: string;
  readonly tagline: string;
  /** One-sentence guidance reused by the compact overview checklist. */
  readonly guideSummary: string;
  readonly steps: readonly PlatformInstallStep[];
}

function steps(
  entries: readonly [title: string, body: string, pasteEmbed?: boolean, caution?: string][],
): readonly PlatformInstallStep[] {
  return entries.map(([title, body, pasteEmbed = false, caution]) => ({
    title,
    body,
    pasteEmbed,
    ...(caution ? { caution } : {}),
  }));
}

export const SETUP_PLATFORMS: readonly SetupPlatform[] = [
  {
    id: 'wordpress',
    name: 'WordPress',
    tagline: 'Self-hosted or WordPress.com',
    guideSummary:
      'Add a Custom HTML block where the widget should appear, paste the snippet, update or publish, then open the public page.',
    steps: steps([
      [
        'Open the page in WordPress',
        'Go to Pages, choose the page where the announcements should appear, then open it in the editor.',
      ],
      [
        'Add a Custom HTML block',
        'Tap the block inserter where the widget should appear, search for Custom HTML, and add that block.',
      ],
      [
        'Paste this into the Custom HTML block',
        'Replace the placeholder in the block with the complete embed snippet.',
        true,
        'If the code appears as visible text on the page, it is in a paragraph or text block instead of a Custom HTML block.',
      ],
      [
        'Update or publish, then visit the page',
        'The editor preview does not count. Open the real public page once in another tab or on your phone.',
      ],
    ]),
  },
  {
    id: 'squarespace',
    name: 'Squarespace',
    tagline: 'Uses a Code block',
    guideSummary:
      'Add a Code block where the widget should appear, paste the snippet, save, then open the published public page.',
    steps: steps([
      [
        'Open the page in Squarespace',
        'Go to Pages, choose the page where the announcements should appear, then tap Edit.',
      ],
      ['Add a Code block', 'Tap an insert point where the widget should appear, then choose Code.'],
      [
        'Paste this into the Code block',
        'Replace the hello-world placeholder with the complete embed snippet.',
        true,
        'If the code appears as visible text on the page, it is in the wrong kind of block.',
      ],
      [
        'Save, then visit the published page',
        'Squarespace preview mode does not count — open the real public page once. Returning to this tab triggers an immediate re-check.',
      ],
    ]),
  },
  {
    id: 'wix',
    name: 'Wix',
    tagline: 'Uses an Embed HTML element',
    guideSummary:
      'Add an Embed HTML element, paste the snippet into its code field, publish, then open the live site page.',
    steps: steps([
      [
        'Open the page in the Wix editor',
        'Choose the page where the announcements should appear from the Pages menu.',
      ],
      [
        'Add an Embed HTML element',
        'Open Add Elements, choose Embed Code, then choose Embed HTML and position the element where the widget should appear.',
      ],
      [
        'Paste this into the code field',
        'Open the element settings and paste the complete embed snippet into the HTML code field.',
        true,
        'Do not use a text element; the browser must receive this as HTML so the script can load.',
      ],
      [
        'Publish, then visit the live page',
        'The Wix editor preview does not count. Open the published public page once.',
      ],
    ]),
  },
  {
    id: 'webflow',
    name: 'Webflow',
    tagline: 'Uses an Embed element',
    guideSummary:
      'Add an Embed element, paste the snippet in the HTML Embed Code Editor, publish, then open the published page.',
    steps: steps([
      [
        'Open the page in Webflow',
        'Open your site in the Designer and choose the page where the announcements should appear.',
      ],
      [
        'Add an Embed element',
        'Open the Add panel, find Embed in the Components section, and place it where the widget should appear.',
      ],
      [
        'Paste this into the HTML Embed Code Editor',
        'Paste the complete embed snippet, then save and close the code editor.',
        true,
        'The snippet must be in an Embed element, not in a text or rich-text element.',
      ],
      [
        'Publish, then visit the published page',
        'Designer preview does not count. Publish the site and open the real public page once.',
      ],
    ]),
  },
  {
    id: 'shopify',
    name: 'Shopify',
    tagline: 'Uses a Custom liquid section',
    guideSummary:
      'Add a Custom liquid section or block in the theme editor, paste the snippet, save, then open the storefront page.',
    steps: steps([
      [
        'Open the theme editor',
        'In Shopify admin, go to Online Store, then Themes, and choose Customize for your live theme.',
      ],
      [
        'Add a Custom liquid section or block',
        'Choose the template for the page where the announcements should appear, then add Custom liquid in that position.',
      ],
      [
        'Paste this into the Custom liquid code box',
        'Paste the complete embed snippet into the code field.',
        true,
        'Do not paste it into rich text; Shopify must output it as HTML in the storefront page.',
      ],
      [
        'Save, then visit the storefront page',
        'The theme editor preview does not count. Open the real storefront URL once.',
      ],
    ]),
  },
  {
    id: 'html',
    name: 'Plain HTML',
    tagline: 'For hand-written or statically generated sites',
    guideSummary:
      'Paste the full snippet into the page HTML inside the body where the widget should appear, deploy, then open the public page.',
    steps: steps([
      [
        'Open the page template or HTML file',
        'Use the source file or template that generates the public page where the announcements should appear.',
      ],
      [
        'Choose the place inside the body',
        'Put the widget where it should visually appear in the page flow, normally inside a main content section.',
      ],
      [
        'Paste this into the HTML source',
        'Paste the complete embed snippet exactly as shown.',
        true,
        'Keep both the mount div and the script tag together; escaping either one will prevent the widget from loading.',
      ],
      [
        'Deploy, then visit the public page',
        'Upload or deploy the change, bypass any stale local preview, and open the real public page once.',
      ],
    ]),
  },
  {
    id: 'other',
    name: 'Something else',
    tagline: 'Generic steps for any HTML-editable site',
    guideSummary:
      'Use your platform’s custom HTML, embed, or code-block feature — not a text-only field — then publish and open the public page.',
    steps: steps([
      [
        'Open the page or template editor',
        'Choose the public page where the announcements should appear in your website tool.',
      ],
      [
        'Find the custom HTML or embed feature',
        'Look for a block, element, section, or page setting named Code, Embed, Custom HTML, or similar. It must output HTML in the page body.',
      ],
      [
        'Paste this into the HTML or embed field',
        'Paste the complete embed snippet exactly as shown.',
        true,
        'If the code appears as visible text, the field is text-only. Use a custom HTML or embed field instead.',
      ],
      [
        'Save or publish, then visit the public page',
        'Builder previews often do not run embeds. Open the real public page once after publishing.',
      ],
    ]),
  },
];

export function isSetupPlatformId(value: unknown): value is SetupPlatformId {
  return SETUP_PLATFORMS.some((platform) => platform.id === value);
}

export function getSetupPlatform(id: SetupPlatformId): SetupPlatform {
  const platform = SETUP_PLATFORMS.find((candidate) => candidate.id === id);
  if (!platform) {
    throw new Error(`Unknown setup platform: ${id}`);
  }
  return platform;
}

/** Numbered plain-text steps used in the developer handoff email. */
export function formatPlatformStepsPlain(platform: SetupPlatform): string {
  return platform.steps
    .map((step, index) => {
      const paste = step.pasteEmbed ? ' Paste the embed code below at this step.' : '';
      return `${index + 1}. ${step.title}: ${step.body}${paste}`;
    })
    .join('\n');
}
