import {
  FEED_CONTENT,
  safeCalloutUrl,
  resolveWidgetPresentation,
  type PublicAnnouncement,
  type WidgetConfig,
  type WidgetType,
} from '@announceit/types';
import { themeById } from './themes.js';

/**
 * Escapes text for both HTML text and attribute contexts. Legacy rows may
 * carry null/undefined/non-string values despite the typed contract, so the
 * input is defensively coerced rather than trusted.
 */
export function escapeHtml(value: unknown): string {
  const text = typeof value === 'string' ? value : String(value ?? '');
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Options for trusted announcement feed markup. */
export interface FeedMarkupOptions {
  readonly feedLabel?: string;
  readonly emptyMessage?: string;
}

function browseButton(action: 'previous' | 'next', label: string, glyph: string): string {
  return `<button type="button" class="announceit-browse-button" data-announceit-action="${action}" aria-label="${escapeHtml(label)}">${glyph}</button>`;
}

/**
 * Width calculation for horizontal card rows. Card-row spacing is padding
 * inside each fixed-width slot, so simple percentage arithmetic remains exact
 * without relying on newer calc multiplication/division support.
 */
function cardRowItemWidth(visibleAtOnce: number): string {
  const visible = Math.max(1, Math.floor(visibleAtOnce));
  return `${100 / visible}%`;
}

/**
 * Builds trusted announcement markup. User-authored announcement fields are
 * escaped here, once, before either a preview iframe or host-page embed sees
 * them. Layout and count inputs are normalized because widget config is a
 * browser-writable JSONB document and must remain untrusted at render time.
 */
export function buildAnnouncementFeedMarkup(
  config: WidgetConfig,
  announcements: readonly Pick<PublicAnnouncement, 'title' | 'content'>[],
  options: FeedMarkupOptions = {},
): string {
  const themeId = themeById(config.themeId).id;
  const feedLabel = escapeHtml(options.feedLabel ?? 'Announcements');
  const presentation = resolveWidgetPresentation(config, 'announcement');
  const layout = presentation.layout;
  const includedAnnouncements = announcements.slice(0, presentation.includeUpTo);
  const items = includedAnnouncements
    .map((announcement, index) => {
      const hidden = layout === 'one-at-a-time' && index > 0 ? ' hidden' : '';
      const body =
        `<h3>${escapeHtml(announcement.title)}</h3>` + `<p>${escapeHtml(announcement.content)}</p>`;
      const contents =
        layout === 'card-row' ? `<div class="announceit-card-inner">${body}</div>` : body;
      return (
        `<article class="announceit-feed-item" aria-posinset="${index + 1}" aria-setsize="${includedAnnouncements.length}"${hidden}>` +
        `${contents}</article>`
      );
    })
    .join('');
  const state = includedAnnouncements.length === 0 ? 'empty' : 'content';
  const empty = `<p class="announceit-message" role="status">${escapeHtml(options.emptyMessage ?? 'No announcements yet.')}</p>`;
  const supportsRotationAttributes = layout === 'one-at-a-time' || layout === 'card-row';
  const autoRotateValue = presentation.autoRotate ? 'true' : 'false';
  const rotateAttributes = supportsRotationAttributes
    ? ` data-auto-rotate="${autoRotateValue}" data-rotate-seconds="${presentation.autoRotateSeconds}"`
    : '';

  let contents = empty;
  if (state !== 'empty') {
    if (layout === 'one-at-a-time') {
      const controls =
        includedAnnouncements.length > 1
          ? `<div class="announceit-browse-controls" aria-label="Announcement navigation">` +
            browseButton('previous', 'Previous announcement', '‹') +
            `<div class="announceit-dots">${includedAnnouncements
              .map(
                (_, index) =>
                  `<button type="button" class="announceit-dot" data-announceit-slide="${index}" aria-label="Show announcement ${index + 1} of ${includedAnnouncements.length}" aria-current="${index === 0 ? 'true' : 'false'}"></button>`,
              )
              .join('')}</div>` +
            browseButton('next', 'Next announcement', '›') +
            `</div>`
          : '';
      contents =
        `<div data-announceit-browsing="arrows-dots"${rotateAttributes}>` +
        `<div class="announceit-feed" role="feed" aria-label="${feedLabel}">${items}</div>${controls}</div>`;
    } else if (layout === 'card-row') {
      const effectiveVisible = Math.max(
        1,
        Math.min(
          presentation.visibleAtOnce,
          includedAnnouncements.length || presentation.visibleAtOnce,
        ),
      );
      const controls =
        includedAnnouncements.length > effectiveVisible
          ? `<div class="announceit-row-controls"><div class="announceit-browse-controls">` +
            browseButton('previous', 'Scroll announcements backward', '‹') +
            browseButton('next', 'Scroll announcements forward', '›') +
            `</div></div>`
          : '';
      contents =
        `<div data-announceit-browsing="scroll"${rotateAttributes}>${controls}` +
        `<div class="announceit-feed announceit-card-scroller" tabindex="0" role="group" aria-label="${feedLabel} card row">${items}</div></div>`;
    } else {
      contents = `<div class="announceit-feed" role="feed" aria-label="${feedLabel}">${items}</div>`;
    }
  }

  const effectiveVisible = Math.max(
    1,
    Math.min(
      presentation.visibleAtOnce,
      includedAnnouncements.length || presentation.visibleAtOnce,
    ),
  );
  const styleAttribute =
    layout === 'card-row'
      ? ` style="--aw-row-item-width:${escapeHtml(cardRowItemWidth(effectiveVisible))}"`
      : '';
  return `<section class="announceit-widget announceit-theme-${themeId}" data-layout="${layout}"${styleAttribute} data-announceit-state="${state}" aria-busy="false" role="region" aria-label="${feedLabel}">${contents}</section>`;
}

/** Produces the same escaped Callout markup for the designer and its embed. */
export function buildCalloutMarkup(config: WidgetConfig): string {
  const content = config.callout;
  if (!content) return '';
  const url = safeCalloutUrl(content.linkUrl);
  const heading = content.heading ? `<h3>${escapeHtml(content.heading)}</h3>` : '';
  const body = content.body ? `<p>${escapeHtml(content.body)}</p>` : '';
  const link =
    url && content.linkLabel
      ? `<a href="${escapeHtml(url)}">${escapeHtml(content.linkLabel)}</a>`
      : '';
  if (!heading && !body && !link) return '';
  return `<section class="announceit-widget announceit-theme-${themeById(config.themeId).id}" data-layout="inline-card" aria-label="Callout"><article class="announceit-callout">${heading}${body}${link}</article></section>`;
}

/** Shared by public embeds, designer previews, and the unsaved content preview. */
export function buildWidgetMarkup(
  type: WidgetType,
  config: WidgetConfig,
  entries: readonly Pick<PublicAnnouncement, 'title' | 'content'>[],
  options: FeedMarkupOptions & { readonly openEntries?: boolean } = {},
): string {
  if (type === 'callout') return buildCalloutMarkup(config);
  if (type === 'announcement') return buildAnnouncementFeedMarkup(config, entries, options);

  const { list, item } = FEED_CONTENT[type];
  const presentation = resolveWidgetPresentation(config, type);
  const layout = presentation.layout;
  const singleOpen = layout === 'accordion-single';
  const featured = layout === 'featured-list';
  const accordionAttribute = singleOpen
    ? ' data-announceit-accordion="single"'
    : ' data-announceit-accordion="multi"';
  const includedEntries = entries.slice(0, presentation.includeUpTo);
  const contents =
    includedEntries.length === 0
      ? `<p class="announceit-message" role="status">No ${item}s published yet.</p>`
      : `<div class="announceit-feed"${accordionAttribute}>${includedEntries
          .map(({ title, content }, index) => {
            const open = options.openEntries || (featured && index === 0);
            return `<details class="announceit-entry"${open ? ' open' : ''}><summary>${escapeHtml(title)}</summary><p>${escapeHtml(content)}</p></details>`;
          })
          .join('')}</div>`;
  return `<section class="announceit-widget announceit-theme-${themeById(config.themeId).id}" data-layout="${layout}" aria-label="${list}">${contents}</section>`;
}
