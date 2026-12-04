/**
 * Live widget preview (WP-16).
 *
 * Renders the in-progress {@link WidgetConfig} into a SANDBOXED iframe via
 * `srcdoc`. The sandbox (no `allow-scripts`) means user `customCss` is fully
 * isolated from the dashboard DOM — it cannot run scripts or restyle the app.
 * The document itself is computed with the same shared renderer contract used
 * by the live runtime. Content loading and error states are intentionally
 * rendered outside that iframe so they cannot be confused for served widget
 * markup.
 */
import { useMemo } from 'react';
import { cva } from 'class-variance-authority';
import type { WidgetConfig } from '@announceit/types';
import { Button, Spinner, StatusMessage, cn } from '@announceit/ui';
import { buildPreviewDocument, type PreviewAnnouncement, type PreviewViewport } from './preview.js';

/** Content resolution state for the preview pane. */
export type PreviewContent =
  | { readonly status: 'loading' }
  | {
      readonly status: 'error';
      readonly message: string;
      readonly onRetry?: () => void;
    }
  | { readonly status: 'ready'; readonly announcements: readonly PreviewAnnouncement[] };

export interface WidgetPreviewProps {
  readonly config: WidgetConfig;
  readonly content: PreviewContent;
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

/** Centered, non-iframe state shown while real preview content is unavailable. */
function PreviewStatus({
  content,
}: {
  readonly content: Exclude<PreviewContent, { status: 'ready' }>;
}) {
  if (content.status === 'loading') {
    return (
      <div
        className="
          flex min-h-55 flex-col items-center justify-center gap-3 p-6 text-caption text-muted
        "
      >
        <Spinner label="Loading published announcements" />
        <p>Loading published announcements…</p>
      </div>
    );
  }

  return (
    <div className="flex min-h-55 items-center justify-center p-6">
      <div className="w-full max-w-md">
        <StatusMessage tone="error">
          <div className="grid gap-3">
            <span>Unable to load published announcements. {content.message}</span>
            {content.onRetry ? (
              <div>
                <Button variant="secondary" onClick={content.onRetry}>
                  Retry preview
                </Button>
              </div>
            ) : null}
          </div>
        </StatusMessage>
      </div>
    </div>
  );
}

/** Renders the sandboxed preview or a clear content-resolution state. */
export function WidgetPreview({ config, content, viewport }: WidgetPreviewProps) {
  const readyAnnouncements = content.status === 'ready' ? content.announcements : null;
  const srcDoc = useMemo(
    () => (readyAnnouncements ? buildPreviewDocument(config, readyAnnouncements) : ''),
    [config, readyAnnouncements],
  );

  return (
    <div className="flex size-full items-start justify-center overflow-auto p-4 bg-checkerboard">
      <div className={cn(frameWrapVariants({ viewport }))}>
        {content.status === 'ready' ? (
          <iframe
            className="block size-full min-h-55 border-0"
            title="Widget preview"
            sandbox=""
            srcDoc={srcDoc}
          />
        ) : (
          <PreviewStatus content={content} />
        )}
      </div>
    </div>
  );
}
