import {
  resolveWidgetPresentation,
  WIDGET_TYPES,
  type WidgetConfig,
  type WidgetType,
} from '@announceit/types';
import { CUSTOM_CSS_MAX_LENGTH } from './sanitize-css.js';
import { isSafeTokenValue, themeById, TOKEN_DEFS } from './themes.js';
import { DESIGN_PREVIEW_VERSION } from './preview-version.js';

export { DESIGN_PREVIEW_SCRIPT } from './preview-version.js';
export const DESIGN_PREVIEW_MAX_BYTES = 256 * 1024;
export const DESIGN_PREVIEW_DATA_ID = 'announceit-preview-data';

type PreviewEntry = { readonly title: string; readonly content: string };

export interface WidgetDesignPreview {
  readonly version: typeof DESIGN_PREVIEW_VERSION;
  readonly widgetId: string;
  readonly widgetType: WidgetType;
  readonly baseRevision: string;
  readonly config: WidgetConfig;
  readonly entries: readonly PreviewEntry[];
}

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Choose a valid AnnounceIt preview file.');
  }
  return value as Record<string, unknown>;
}

function string(value: unknown, max: number): string {
  if (typeof value !== 'string' || value.length > max) {
    throw new Error('The preview contains an invalid or oversized value.');
  }
  return value;
}

function widgetType(value: unknown): WidgetType {
  if (typeof value === 'string' && Object.hasOwn(WIDGET_TYPES, value)) return value as WidgetType;
  throw new Error('The preview uses an unknown widget type.');
}

function tokensOf(tokens: WidgetConfig['tokens']): WidgetConfig['tokens'] {
  return Object.fromEntries(
    TOKEN_DEFS.flatMap(({ key }) => {
      const value = tokens?.[key];
      return typeof value === 'string' && value.length <= 512 && isSafeTokenValue(value)
        ? [[key, value]]
        : [];
    }),
  );
}

function designConfig(type: WidgetType, config: WidgetConfig): WidgetConfig {
  const presentation = resolveWidgetPresentation(config, type);
  return {
    themeId: themeById(config.themeId).id,
    tokens: tokensOf(config.tokens),
    customCss:
      typeof config.customCss === 'string'
        ? config.customCss.trim().slice(0, CUSTOM_CSS_MAX_LENGTH) || null
        : null,
    maxItems: null,
    layout: presentation.layout,
    includeUpTo: presentation.includeUpTo,
    visibleAtOnce: presentation.visibleAtOnce,
    autoRotate: presentation.autoRotate,
    autoRotateSeconds: presentation.autoRotateSeconds,
  };
}

async function revision(config: WidgetConfig): Promise<string> {
  const encoded = new TextEncoder().encode(JSON.stringify(config));
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** Input has already been read using the owner's or editor's widget scope. */
export async function createWidgetDesignPreview(
  widgetId: string,
  type: WidgetType,
  saved: WidgetConfig,
  publicContent?: { readonly config: WidgetConfig; readonly entries: readonly PreviewEntry[] },
): Promise<WidgetDesignPreview> {
  const config = designConfig(type, saved);
  const callout =
    publicContent?.config.callout ??
    (!publicContent && type === 'callout'
      ? {
          heading: 'New this week',
          body: 'A short update for your visitors.',
          linkLabel: 'Learn more',
          linkUrl: 'https://example.com/',
        }
      : undefined);
  return {
    version: DESIGN_PREVIEW_VERSION,
    widgetId,
    widgetType: type,
    baseRevision: await revision(config),
    config: callout ? { ...config, callout } : config,
    entries: type === 'callout' ? [] : (publicContent?.entries ?? SAMPLE_ENTRIES),
  };
}

const SAMPLE_ENTRIES: readonly PreviewEntry[] = [
  { title: 'New this week', content: 'Introduce a new feature and tell visitors how to try it.' },
  { title: 'What should I know?', content: 'Answer a common question in a few lines.' },
  { title: 'Coming soon', content: 'Share what you are working on next.' },
];

/** Safe raw text for a script element containing only JSON. */
export function previewJson(value: unknown): string {
  return JSON.stringify(value, null, 2).replaceAll('<', '\\u003c');
}

export function previewMount(widgetId: string): string {
  return `<div data-announceit="${widgetId}"></div>`;
}

/** Complete offline page. The script comes from this app's versioned static asset. */
export function buildStandalonePreview(preview: WidgetDesignPreview, viewerScript: string): string {
  return `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; frame-src 'self'; base-uri 'none'; form-action 'none'">
<title>AnnounceIt local widget preview</title>
<style>
  body { font: 16px system-ui, sans-serif; margin: 1rem auto; padding: 0 1rem; max-width: 64rem; }
  textarea, iframe { display: block; width: 100%; box-sizing: border-box; margin: .5rem 0; }
  textarea { min-height: 8rem; font-family: monospace; }
  iframe { height: 28rem; border: 1px solid #888; }
</style>
<main data-announceit-preview-editor>
  <h1>Local widget preview</h1>
  <label for="preview-css">Custom CSS</label>
  <textarea id="preview-css" maxlength="${CUSTOM_CSS_MAX_LENGTH}"></textarea>
  <button type="button" id="preview-save">Download CSS changes for review</button>
  <p id="preview-message" role="status"></p>
  <iframe title="Widget preview" id="preview-frame" sandbox="allow-scripts"></iframe>
  <details><summary>Current styles</summary><pre id="preview-styles"></pre></details>
</main>
<script type="application/json" id="${DESIGN_PREVIEW_DATA_ID}">${previewJson(preview)}</script>
<script>${viewerScript.replace(/<\/script/gi, '<\\/script')}</script>
</html>`;
}

export function parseWidgetDesignPreview(text: string): WidgetDesignPreview {
  if (text.length > DESIGN_PREVIEW_MAX_BYTES) throw new Error('This preview file is too large.');
  const data = record(JSON.parse(text));
  if (data['version'] !== DESIGN_PREVIEW_VERSION) {
    throw new Error('The renderer changed. Download a fresh preview before importing.');
  }
  const id = string(data['widgetId'], 36);
  if (!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id)) {
    throw new Error('The preview has an invalid widget ID.');
  }
  const type = widgetType(data['widgetType']);
  const raw = record(data['config']);
  const overrides = record(raw['tokens']);
  const tokens = Object.fromEntries(
    Object.entries(overrides).map(([key, value]) => [key, string(value, 512)]),
  );
  const css = raw['customCss'] == null ? null : string(raw['customCss'], CUSTOM_CSS_MAX_LENGTH);
  const config = designConfig(type, {
    ...raw,
    themeId: string(raw['themeId'], 64),
    tokens,
    customCss: css,
    maxItems: null,
  });
  const callout = raw['callout'] && type === 'callout' ? record(raw['callout']) : null;
  const entries: unknown = data['entries'];
  if (!Array.isArray(entries) || entries.length > 25)
    throw new Error('The preview has an invalid feed.');
  return {
    version: DESIGN_PREVIEW_VERSION,
    widgetId: id,
    widgetType: type,
    baseRevision: string(data['baseRevision'], 64),
    config: callout
      ? {
          ...config,
          callout: {
            heading: string(callout['heading'], 8064),
            body: string(callout['body'], 8064),
            linkLabel: string(callout['linkLabel'], 8064),
            linkUrl: string(callout['linkUrl'], 8064),
          },
        }
      : config,
    entries: entries.map((item: unknown) => {
      const entry = record(item);
      return { title: string(entry['title'], 8064), content: string(entry['content'], 8064) };
    }),
  };
}

export async function reviewWidgetDesignPreview(
  preview: WidgetDesignPreview,
  widgetId: string,
  type: WidgetType,
  saved: WidgetConfig,
): Promise<Pick<WidgetConfig, 'tokens' | 'customCss'>> {
  if (preview.widgetId !== widgetId || preview.widgetType !== type) {
    throw new Error('This preview belongs to a different widget.');
  }
  const base = designConfig(type, saved);
  if (preview.baseRevision !== (await revision(base))) {
    throw new Error('The saved design changed. Download a fresh preview and reapply your CSS.');
  }
  const layout = designConfig(type, {
    ...preview.config,
    tokens: base.tokens,
    customCss: base.customCss,
  });
  if (JSON.stringify(layout) !== JSON.stringify(base)) {
    throw new Error('Update theme and layout in the dashboard, then download a fresh preview.');
  }
  const tokens = { ...saved.tokens };
  for (const { key } of TOKEN_DEFS) delete tokens[key];
  return {
    tokens: { ...tokens, ...preview.config.tokens },
    customCss:
      preview.config.customCss === base.customCss ? saved.customCss : preview.config.customCss,
  };
}
