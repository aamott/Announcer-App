import type { WidgetConfig, WidgetType } from '@announceit/types';
import {
  buildStandalonePreview,
  createWidgetDesignPreview,
  DESIGN_PREVIEW_MAX_BYTES,
  DESIGN_PREVIEW_SCRIPT,
  parseWidgetDesignPreview,
  reviewWidgetDesignPreview,
} from '@announceit/widget-renderer/design-preview';

export function downloadPreviewFile(name: string, content: string, type: string): void {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

interface DesignIdentity {
  readonly id: string;
  readonly type: WidgetType;
  readonly config: WidgetConfig;
}

export async function downloadLocalDesign({ id, type, config }: DesignIdentity): Promise<void> {
  const preview = await createWidgetDesignPreview(id, type, config);
  const response = await fetch(DESIGN_PREVIEW_SCRIPT);
  if (!response.ok || !response.headers.get('content-type')?.includes('javascript')) {
    throw new Error('The local preview is unavailable. Reload and try again.');
  }
  downloadPreviewFile(
    'announceit-preview.html',
    buildStandalonePreview(preview, await response.text()),
    'text/html',
  );
}

export async function readLocalDesign(file: File, { id, type, config }: DesignIdentity) {
  if (file.size > DESIGN_PREVIEW_MAX_BYTES) throw new Error('This preview file is too large.');
  return reviewWidgetDesignPreview(parseWidgetDesignPreview(await file.text()), id, type, config);
}
