import { useCallback, useEffect, useMemo, useRef } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import type { WidgetConfig, WidgetType } from '@announceit/types';
import { Button, Spinner, StatusMessage, cn } from '@announceit/ui';
import {
  buildPreviewDocument,
  PREVIEW_WIDTHS,
  type PreviewAnnouncement,
  type PreviewViewport,
} from './preview.js';
import {
  inspectedPreviewPart,
  previewHighlightMessage,
  type PreviewPartId,
} from './previewInspection.js';
import type { PreviewPageContext } from './previewPreferences.js';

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
  readonly widgetType?: WidgetType;
  readonly content: PreviewContent;
  readonly viewport: PreviewViewport;
  readonly pageContext: PreviewPageContext;
  readonly customColor: string;
  readonly reloadKey: number;
  readonly compact: boolean;
  readonly inspecting: boolean;
  readonly inspectedPart?: PreviewPartId | undefined;
  readonly onInspectPart: (part: PreviewPartId) => void;
}

/**
 * Fixed colors for simulated customer surfaces. Checkerboard is also fixed so
 * transparency judgment does not change when the dashboard itself is dark.
 */
function contextStyle(context: PreviewPageContext, customColor: string): CSSProperties {
  if (context === 'dark') return { background: '#14171c' };
  if (context === 'custom') return { background: customColor };
  if (context === 'checkerboard') {
    return {
      background: 'repeating-conic-gradient(#ffffff 0% 25%, #d7dce2 0% 50%) 0 0 / 20px 20px',
    };
  }
  return { background: '#ffffff' };
}

/** Relative-luminance heuristic used only to keep the simulated wireframe legible. */
function customColorIsDark(hex: string): boolean {
  const red = Number.parseInt(hex.slice(1, 3), 16) / 255;
  const green = Number.parseInt(hex.slice(3, 5), 16) / 255;
  const blue = Number.parseInt(hex.slice(5, 7), 16) / 255;
  return red * 0.2126 + green * 0.7152 + blue * 0.0722 < 0.42;
}

interface WireframePalette {
  readonly text: string;
  readonly line: string;
  readonly faintLine: string;
}

/**
 * Foreground/line colors for the simulated customer page. These are stage-only
 * literals (the documented §8 exception), selected according to the simulated
 * surface rather than the dashboard theme.
 */
function wireframePalette(dark: boolean): WireframePalette {
  if (dark) {
    return {
      text: 'rgba(255, 255, 255, 0.82)',
      line: 'rgba(255, 255, 255, 0.28)',
      faintLine: 'rgba(255, 255, 255, 0.14)',
    };
  }
  return {
    text: 'rgba(20, 23, 28, 0.76)',
    line: 'rgba(20, 23, 28, 0.22)',
    faintLine: 'rgba(20, 23, 28, 0.11)',
  };
}

function Wireline({
  width,
  palette,
  faint = false,
}: {
  readonly width: string;
  readonly palette: WireframePalette;
  readonly faint?: boolean;
}) {
  return (
    <span
      className="block h-1.5 rounded-full"
      style={{ width, background: faint ? palette.faintLine : palette.line }}
      aria-hidden="true"
    />
  );
}

/**
 * Honest structural customer-page wireframe around the real widget iframe.
 * It is deliberately generic HTML chrome/copy — not a screenshot, scrape, or
 * claim about the customer's actual site — while still answering contrast and
 * visual-weight questions better than an empty surround.
 */
function SimulatedPage({
  context,
  customColor,
  compact,
  palette,
  children,
}: {
  readonly context: PreviewPageContext;
  readonly customColor: string;
  readonly compact: boolean;
  readonly palette: WireframePalette;
  readonly children: ReactNode;
}) {
  return (
    <div
      className={compact ? 'h-full' : 'min-h-84 md:min-h-140'}
      style={contextStyle(context, customColor)}
      aria-label="Simulated customer page"
    >
      <div className={cn('mx-auto max-w-210 px-4', compact && 'h-full')}>
        <div
          className={cn('flex items-center gap-4 border-b py-3', compact && 'hidden')}
          style={{ borderColor: palette.faintLine }}
        >
          <span className="text-caption font-bold" style={{ color: palette.text }}>
            Simulated page
          </span>
          <span className="ml-auto flex items-center gap-3" aria-hidden="true">
            <Wireline width="34px" palette={palette} faint />
            <Wireline width="46px" palette={palette} faint />
            <Wireline width="28px" palette={palette} faint />
          </span>
        </div>
        <div className={cn('grid gap-2 py-4', compact && 'hidden')}>
          <Wireline width="82%" palette={palette} faint />
          <Wireline width="64%" palette={palette} faint />
        </div>
        <section
          className={cn('mx-auto max-w-150', compact && 'h-full')}
          aria-label="Previewed widget embed"
        >
          {children}
        </section>
        <div className={cn('grid gap-2 py-5', compact && 'hidden')}>
          <Wireline width="92%" palette={palette} faint />
          <Wireline width="76%" palette={palette} faint />
          <Wireline width="58%" palette={palette} faint />
        </div>
      </div>
    </div>
  );
}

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
          flex min-h-52 flex-col items-center justify-center gap-3 p-6 text-caption text-muted
        "
      >
        <Spinner label="Loading published announcements" />
        <p>Loading published announcements…</p>
      </div>
    );
  }

  return (
    <div className="flex min-h-52 items-center justify-center p-6">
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

/** Keeps the same simulated page and sandbox mounted as the workspace resizes. */
export function WidgetPreview({
  config,
  widgetType = 'announcement',
  content,
  viewport,
  pageContext,
  customColor,
  reloadKey,
  compact,
  inspecting,
  inspectedPart,
  onInspectPart,
}: WidgetPreviewProps) {
  const frame = useRef<HTMLIFrameElement>(null);
  const siteIsDark =
    pageContext === 'dark' || (pageContext === 'custom' && customColorIsDark(customColor));
  const readyAnnouncements = content.status === 'ready' ? content.announcements : null;
  const srcDoc = useMemo(
    () =>
      readyAnnouncements
        ? buildPreviewDocument(config, readyAnnouncements, widgetType, {
            siteIsDark,
            ...(inspecting && { inspectionOrigin: window.location.origin }),
          })
        : '',
    [config, inspecting, readyAnnouncements, siteIsDark, widgetType],
  );

  useEffect(() => {
    if (!inspecting) return;
    function onMessage(event: MessageEvent<unknown>) {
      // A sandbox without allow-same-origin has an opaque origin.
      if (event.origin !== 'null') return;
      if (event.source !== frame.current?.contentWindow) return;
      const part = inspectedPreviewPart(event.data, widgetType);
      if (part) onInspectPart(part);
    }
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [inspecting, onInspectPart, widgetType]);

  // The sandboxed srcdoc iframe has an opaque 'null' origin, so the target
  // must be '*'; only the part-ID enum value is ever sent.
  const syncHighlight = useCallback(() => {
    frame.current?.contentWindow?.postMessage(previewHighlightMessage(inspectedPart), '*');
  }, [inspectedPart]);

  useEffect(() => {
    if (inspecting) syncHighlight();
  }, [inspecting, srcDoc, syncHighlight]);

  return (
    <div className="min-h-0 flex-1 overflow-auto bg-canvas">
      <div className={cn('flex h-full w-max min-w-full justify-center', !compact && 'items-start')}>
        <div
          className={cn(
            'shrink-0',
            !compact && 'm-3 overflow-hidden rounded-card shadow-card ring-1 ring-border md:m-5',
          )}
          style={{ width: PREVIEW_WIDTHS[viewport] }}
          data-device-frame
        >
          <SimulatedPage
            context={pageContext}
            customColor={customColor}
            compact={compact}
            palette={wireframePalette(siteIsDark)}
          >
            {content.status === 'ready' ? (
              <iframe
                key={reloadKey}
                ref={frame}
                className={cn(
                  'block w-full border-0 bg-transparent',
                  compact ? 'h-full' : 'h-52 md:h-64',
                )}
                title="Widget preview"
                sandbox="allow-scripts"
                srcDoc={srcDoc}
                onLoad={() => {
                  // A reloaded document loses its markers; resend the selection.
                  if (inspecting) syncHighlight();
                }}
              />
            ) : (
              <PreviewStatus content={content} />
            )}
          </SimulatedPage>
        </div>
      </div>
    </div>
  );
}
