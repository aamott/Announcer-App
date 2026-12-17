import type { WidgetType } from '@announceit/types';

const INSPECTION_MESSAGE = 'announceit:preview-inspection';

const PARTS = {
  widget: {
    label: 'Widget',
    selector: '.announceit-widget',
    tokens: ['--aw-bg', '--aw-text', '--aw-font', '--aw-font-size'],
  },
  feed: {
    label: 'List',
    selector: '.announceit-widget .announceit-feed',
    tokens: ['--aw-gap'],
  },
  card: {
    label: 'Card',
    selector: '.announceit-widget article',
    tokens: ['--aw-bg', '--aw-border', '--aw-radius', '--aw-padding'],
  },
  heading: {
    label: 'Heading',
    selector: '.announceit-widget h3',
    tokens: ['--aw-title-size', '--aw-accent'],
  },
  body: {
    label: 'Body text',
    selector: '.announceit-widget article p',
    tokens: ['--aw-text', '--aw-font', '--aw-font-size'],
  },
  link: {
    label: 'Callout link',
    selector: '.announceit-widget .announceit-callout a',
    tokens: ['--aw-accent'],
  },
  navigation: {
    label: 'Browsing button',
    selector: '.announceit-widget .announceit-browse-button',
    tokens: ['--aw-bg', '--aw-accent', '--aw-border', '--aw-radius'],
  },
  dots: {
    label: 'Page indicator',
    selector: '.announceit-widget .announceit-dot',
    tokens: ['--aw-accent', '--aw-bg'],
  },
  entry: {
    label: 'Expandable entry',
    selector: '.announceit-widget .announceit-entry',
    tokens: ['--aw-border', '--aw-radius'],
  },
  summary: {
    label: 'Entry title',
    selector: '.announceit-widget .announceit-entry summary',
    tokens: ['--aw-title-size', '--aw-accent', '--aw-padding'],
  },
  entryBody: {
    label: 'Entry text',
    selector: '.announceit-widget .announceit-entry p',
    tokens: ['--aw-text', '--aw-font', '--aw-padding'],
  },
} as const;

export type PreviewPartId = keyof typeof PARTS;

const DISCLOSURE_PARTS = ['widget', 'feed', 'entry', 'summary', 'entryBody'] as const;
const PARTS_BY_WIDGET: Record<WidgetType, readonly PreviewPartId[]> = {
  announcement: ['widget', 'feed', 'card', 'heading', 'body', 'navigation', 'dots'],
  callout: ['widget', 'card', 'heading', 'body', 'link'],
  blog: DISCLOSURE_PARTS,
  faq: DISCLOSURE_PARTS,
};

export function previewParts(type: WidgetType) {
  return PARTS_BY_WIDGET[type].map((id) => ({ id, ...PARTS[id] }));
}

export function previewPartId(value: unknown, type: WidgetType): PreviewPartId | undefined {
  return PARTS_BY_WIDGET[type].find((id) => id === value);
}

export function setFrameInspection(frame: HTMLIFrameElement | null, active: boolean) {
  // The sandbox uses an opaque origin. No page data is sent across the boundary.
  frame?.contentWindow?.postMessage({ type: INSPECTION_MESSAGE, active }, '*');
}

export function inspectedPreviewPart(
  event: MessageEvent<unknown>,
  frame: HTMLIFrameElement | null,
  type: WidgetType,
): PreviewPartId | undefined {
  if (!frame?.contentWindow || event.source !== frame.contentWindow || event.origin !== 'null') {
    return undefined;
  }
  const data = event.data as { type?: unknown; part?: unknown } | null;
  return data?.type === INSPECTION_MESSAGE ? previewPartId(data.part, type) : undefined;
}

/** Only Designer preview documents receive this script. Public markup stays unchanged. */
export function previewInspectionScript(type: WidgetType): string {
  const selectors = previewParts(type).map(({ id, selector }) => [id, selector]);
  return `(() => {
    const type = ${JSON.stringify(INSPECTION_MESSAGE)};
    const parts = ${JSON.stringify(selectors)};
    const selectedMarker = 'data-announceit-inspected';
    let active = false;
    let selected;
    window.addEventListener('message', (event) => {
      if (event.source !== window.parent || event.data?.type !== type) return;
      active = event.data.active === true;
      if (!active) selected?.removeAttribute(selectedMarker);
    });
    document.addEventListener('click', (event) => {
      if (!active || !(event.target instanceof Element)) return;
      const element = event.target.closest(parts.map(([, selector]) => selector).join(','));
      if (!element) return;
      const part = parts.find(([, selector]) => element.matches(selector));
      if (!part) return;
      event.preventDefault();
      event.stopPropagation();
      selected?.removeAttribute(selectedMarker);
      selected = element;
      selected.setAttribute(selectedMarker, '');
      window.parent.postMessage({ type, part: part[0] }, '*');
    }, true);
  })();`;
}
