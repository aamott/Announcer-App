import { webcrypto } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildStandalonePreview,
  createWidgetDesignPreview,
  DESIGN_PREVIEW_DATA_ID,
  previewJson,
  previewMount,
} from '@announceit/widget-renderer/design-preview';
import { startLocalPreview } from './localPreview.js';

const widget = 'd15ea5ed-0000-4000-a000-000000000001';
const config = {
  themeId: 'default',
  tokens: {},
  customCss: 'p { color: purple; }',
  maxItems: null,
};

afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function snapshot() {
  vi.stubGlobal('crypto', webcrypto);
  return createWidgetDesignPreview(widget, 'announcement', config);
}

describe('offline widget viewer', () => {
  it('mounts the same widget state in a localhost page and applies the sanitized CSS', async () => {
    const design = await snapshot();
    vi.stubGlobal('location', new URL('http://localhost:3000/demo'));
    document.body.innerHTML = `${previewMount(widget)}
      <script type="application/json" id="${DESIGN_PREVIEW_DATA_ID}">${previewJson(design)}</script>`;
    startLocalPreview();
    const mount = document.querySelector('[data-announceit]');
    expect(mount?.getAttribute('data-announceit-state')).toBe('content');
    expect(mount?.querySelector('style')?.textContent).toContain(config.customCss);
    expect(mount?.textContent).toContain('New this week');
  });

  it('updates the standalone preview and downloads edits without a network request', async () => {
    const design = await snapshot();
    vi.stubGlobal('location', new URL('file:///preview.html'));
    const request = vi.fn();
    vi.stubGlobal('fetch', request);
    vi.useFakeTimers();
    const url = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:test');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const anchor = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    document.body.innerHTML = buildStandalonePreview(design, '');
    startLocalPreview();
    const css = document.querySelector<HTMLTextAreaElement>('#preview-css');
    if (!css) throw new Error('Missing local preview CSS editor.');
    expect(css.value).toBe(config.customCss);
    css.value = 'p { color: orange; }';
    css.dispatchEvent(new Event('input'));
    vi.advanceTimersByTime(150);
    expect(document.querySelector('iframe')?.srcdoc).toContain('color: orange');
    expect(document.getElementById('preview-styles')?.textContent).toContain('color: orange');
    document.querySelector<HTMLButtonElement>('#preview-save')?.click();
    expect(url).toHaveBeenCalledWith(expect.any(Blob));
    expect(anchor).toHaveBeenCalledOnce();
    expect(request).not.toHaveBeenCalled();
  });

  it('rejects opening the local preview on a deployed site', async () => {
    const design = await snapshot();
    vi.stubGlobal('location', new URL('https://example.com/'));
    document.body.innerHTML = buildStandalonePreview(design, '');
    startLocalPreview();
    expect(document.getElementById('preview-message')?.textContent).toContain('localhost');
    expect(document.querySelector('iframe')?.srcdoc).toBe('');
  });
});
