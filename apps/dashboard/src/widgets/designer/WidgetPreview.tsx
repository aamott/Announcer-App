/**
 * Live, client-side widget preview (WP-16).
 *
 * Renders the in-progress {@link WidgetConfig} into a SANDBOXED iframe via
 * `srcdoc`. The sandbox (no `allow-scripts`) means user `customCss`
 * is fully isolated from the dashboard DOM — it cannot run scripts or restyle
 * the app. No network requests are made; the document is computed entirely from
 * the draft config + sample content (see {@link buildPreviewDocument}).
 */
import { useMemo } from 'react';
import { cva } from 'class-variance-authority';
import type { WidgetConfig } from '@announceit/types';
import { cn } from '@announceit/ui';
import { buildPreviewDocument, type PreviewAnnouncement, type PreviewViewport } from './preview.js';

export interface WidgetPreviewProps {
  readonly config: WidgetConfig;
  readonly announcements: readonly PreviewAnnouncement[];
  readonly viewport: PreviewViewport;
}

/**
 * Preview frame shell; the max width tracks the selected viewport so the
 * customer sees the embed at realistic device widths. Width transitions are
 * animated so switching viewports feels smooth.
 */
const frameWrapVariants = cva(
  `
    mx-auto w-full overflow-hidden rounded-control border border-border bg-canvas shadow-card
    transition-all
  `,
  {
    variants: {
      viewport: {
        desktop: 'max-w-preview-desktop',
        tablet: 'max-w-preview-tablet',
        mobile: 'max-w-preview-mobile',
      },
    },
  },
);

/** Renders the sandboxed preview at the selected viewport width. */
export function WidgetPreview({ config, announcements, viewport }: WidgetPreviewProps) {
  const srcDoc = useMemo(
    () => buildPreviewDocument(config, announcements),
    [config, announcements],
  );

  return (
    <div className="flex size-full items-start justify-center overflow-auto p-4 bg-checkerboard">
      <div className={cn(frameWrapVariants({ viewport }))}>
        <iframe
          className="block size-full min-h-55 border-0"
          title="Widget preview"
          sandbox=""
          srcDoc={srcDoc}
        />
      </div>
    </div>
  );
}
