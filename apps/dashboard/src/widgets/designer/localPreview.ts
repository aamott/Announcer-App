import { buildRenderedWidget, WIDGET_BROWSING_SCRIPT } from '@announceit/widget-renderer';
import {
  DESIGN_PREVIEW_DATA_ID,
  parseWidgetDesignPreview,
  previewJson,
  previewMount,
  type WidgetDesignPreview,
} from '@announceit/widget-renderer/design-preview';
import { downloadPreviewFile } from './downloadPreview.js';

function rendered(preview: WidgetDesignPreview) {
  return buildRenderedWidget(preview.widgetType, preview.config, preview.entries, preview.widgetId);
}

function paint(mount: HTMLElement, output: ReturnType<typeof rendered>): void {
  const style = document.createElement('style');
  style.textContent = output.css;
  const template = document.createElement('template');
  template.innerHTML = output.markup;
  mount.dataset['announceitState'] = output.state;
  mount.setAttribute('aria-busy', 'false');
  mount.replaceChildren(style, template.content);
}

function renderFrame(frame: HTMLIFrameElement, preview: WidgetDesignPreview): void {
  const output = rendered(preview);
  const styles = document.getElementById('preview-styles');
  if (styles) styles.textContent = output.css;
  frame.srcdoc = `<!doctype html>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'">
${previewMount(preview.widgetId)}
<script type="application/json" id="preview-output">${previewJson(output)}</script>
<script>
${WIDGET_BROWSING_SCRIPT};
var mount = document.querySelector('[data-announceit]');
(${paint.toString()})(mount, JSON.parse(document.getElementById('preview-output').textContent));
announceitInitBrowsing(mount);
document.addEventListener('click', function(event) {
  if (event.target.closest('a')) event.preventDefault();
});
</script>`;
}

function startEditor(preview: WidgetDesignPreview): void {
  const frame = document.querySelector<HTMLIFrameElement>('#preview-frame');
  const css = document.querySelector<HTMLTextAreaElement>('#preview-css');
  const save = document.querySelector<HTMLButtonElement>('#preview-save');
  if (!frame || !css || !save) return;
  css.value = preview.config.customCss ?? '';
  function edited(): WidgetDesignPreview {
    return { ...preview, config: { ...preview.config, customCss: css?.value.trim() || null } };
  }
  let renderTimer: ReturnType<typeof setTimeout>;
  css.addEventListener('input', () => {
    clearTimeout(renderTimer);
    renderTimer = setTimeout(() => renderFrame(frame, edited()), 150);
  });
  save.addEventListener('click', () => {
    downloadPreviewFile('announceit-design.json', previewJson(edited()), 'application/json');
  });
  renderFrame(frame, preview);
}

function startSitePreview(preview: WidgetDesignPreview): void {
  const mount = document.querySelector<HTMLElement>(`[data-announceit="${preview.widgetId}"]`);
  if (!mount) return;
  paint(mount, rendered(preview));
  const behavior = document.createElement('script');
  behavior.textContent = `${WIDGET_BROWSING_SCRIPT};announceitInitBrowsing(document.currentScript.parentElement);`;
  mount.append(behavior);
  behavior.remove();
}

export function startLocalPreview(): void {
  const data = document.getElementById(DESIGN_PREVIEW_DATA_ID);
  if (!data?.textContent) return;
  try {
    if (
      location.protocol !== 'file:' &&
      !['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)
    ) {
      throw new Error('Open the preview on your computer or a localhost site.');
    }
    const preview = parseWidgetDesignPreview(data.textContent);
    if (document.querySelector('[data-announceit-preview-editor]')) startEditor(preview);
    else startSitePreview(preview);
  } catch (error) {
    const message = document.getElementById('preview-message');
    if (message)
      message.textContent = error instanceof Error ? error.message : 'Unable to open the preview.';
    else console.error('AnnounceIt local preview:', error);
  }
}

if (document.readyState === 'loading')
  document.addEventListener('DOMContentLoaded', startLocalPreview, { once: true });
else startLocalPreview();
