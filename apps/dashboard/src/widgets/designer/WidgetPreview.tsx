/**
 * Live widget preview stage for the routed designer.
 *
 * The widget itself still renders into a SANDBOXED iframe via `srcdoc` using
 * the shared runtime-renderer contract. Around that iframe, the stage simulates
 * the two independent axes users need to judge: device width and the page
 * context behind the embed. The page context is deliberately honest — a flat
 * light/dark/custom/checkerboard surround, never fabricated customer branding,
 * copy, screenshots, or fake site content.
 *
 * Token exception (plans/ui-overhaul/05-designer.md §8): fixed literal colors
 * inside the stage are NOT dashboard palette usage. They simulate arbitrary
 * customer sites and must remain independent of dashboard light/dark mode.
 */
import { useMemo, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import {
  FEED_CONTENT,
  isFeedWidgetType,
  resolveWidgetPresentation,
  type WidgetConfig,
  type WidgetType,
} from '@announceit/types';
import { Button, Spinner, StatusMessage, cn } from '@announceit/ui';
import {
  buildPreviewDocument,
  PREVIEW_WIDTHS,
  type PreviewAnnouncement,
  type PreviewViewport,
} from './preview.js';
import type { PreviewPageContext } from './previewPreferences.js';
import { SegmentedRadioGroup } from './SegmentedRadioGroup.js';
import { themeById } from './themes.js';
import { DesktopIcon, MobileIcon, RefreshIcon, TabletIcon } from './icons.js';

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
  readonly onViewportChange: (viewport: PreviewViewport) => void;
  readonly pageContext: PreviewPageContext;
  readonly onPageContextChange: (context: PreviewPageContext) => void;
  readonly customColor: string;
  readonly onCustomColorChange: (color: string) => void;
  /** Reloads the underlying content query when available. */
  readonly onReloadContent?: () => void;
  /** Keyboard-constrained phone Code mode: chromeless live preview only. */
  readonly compact?: boolean;
}

const VIEWPORT_LABELS: Readonly<Record<PreviewViewport, string>> = {
  desktop: 'Desktop',
  tablet: 'Tablet',
  mobile: 'Mobile',
};

const CONTEXT_LABELS: Readonly<Record<PreviewPageContext, string>> = {
  light: 'Your site',
  dark: 'Dark page',
  checkerboard: 'Checkerboard',
  custom: 'Custom…',
};

function ViewportGlyph({ viewport }: { readonly viewport: PreviewViewport }) {
  if (viewport === 'tablet') return <TabletIcon className="size-3.5" />;
  if (viewport === 'mobile') return <MobileIcon className="size-3.5" />;
  return <DesktopIcon className="size-3.5" />;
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
  readonly muted: string;
  readonly line: string;
  readonly faintLine: string;
  readonly card: string;
}

/**
 * Foreground/line colors for the simulated customer page. These are stage-only
 * literals (the documented §8 exception), selected according to the simulated
 * surface rather than the dashboard theme.
 */
function wireframePalette(context: PreviewPageContext, customColor: string): WireframePalette {
  const dark = context === 'dark' || (context === 'custom' && customColorIsDark(customColor));
  if (dark) {
    return {
      text: 'rgba(255, 255, 255, 0.82)',
      muted: 'rgba(255, 255, 255, 0.56)',
      line: 'rgba(255, 255, 255, 0.28)',
      faintLine: 'rgba(255, 255, 255, 0.14)',
      card: 'rgba(255, 255, 255, 0.07)',
    };
  }
  return {
    text: 'rgba(20, 23, 28, 0.76)',
    muted: 'rgba(20, 23, 28, 0.52)',
    line: 'rgba(20, 23, 28, 0.22)',
    faintLine: 'rgba(20, 23, 28, 0.11)',
    card: 'rgba(255, 255, 255, 0.58)',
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
  children,
}: {
  readonly context: PreviewPageContext;
  readonly customColor: string;
  readonly children: ReactNode;
}) {
  const palette = wireframePalette(context, customColor);
  return (
    <div
      className="h-84 overflow-y-auto md:h-140"
      style={contextStyle(context, customColor)}
      aria-label="Simulated customer page"
    >
      <div className="mx-auto max-w-210 px-4">
        <div
          className="flex items-center gap-4 border-b py-3"
          style={{ borderColor: palette.faintLine }}
        >
          <span className="text-caption font-bold" style={{ color: palette.text }}>
            Example page
          </span>
          <span className="ml-auto flex items-center gap-3" aria-hidden="true">
            <Wireline width="34px" palette={palette} faint />
            <Wireline width="46px" palette={palette} faint />
            <Wireline width="28px" palette={palette} faint />
          </span>
        </div>
        <div className="grid gap-2 py-4">
          <span
            className="w-max rounded-full px-2 py-0.5 text-micro font-semibold"
            style={{ background: palette.card, color: palette.muted }}
          >
            Simulated page content
          </span>
          <span className="text-title/tight font-bold" style={{ color: palette.text }}>
            Your page headline
          </span>
          <Wireline width="82%" palette={palette} faint />
          <Wireline width="64%" palette={palette} faint />
        </div>
        <section className="mx-auto max-w-150" aria-label="Previewed widget embed">
          {children}
        </section>
        <div className="grid gap-2 py-5">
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

function toolbarButton(content: ReactNode, label: string): ReactNode {
  return (
    <>
      {content}
      <span className="hidden md:inline">{label}</span>
    </>
  );
}

/** Renders the complete preview stage: controls, honest page context, and status line. */
export function WidgetPreview({
  config,
  widgetType = 'announcement',
  content,
  viewport,
  onViewportChange,
  pageContext,
  onPageContextChange,
  customColor,
  onCustomColorChange,
  onReloadContent,
  compact = false,
}: WidgetPreviewProps) {
  const readyAnnouncements = content.status === 'ready' ? content.announcements : null;
  const [frameReloadKey, setFrameReloadKey] = useState(0);
  const srcDoc = useMemo(
    () => (readyAnnouncements ? buildPreviewDocument(config, readyAnnouncements, widgetType) : ''),
    [config, readyAnnouncements, widgetType],
  );
  const width = PREVIEW_WIDTHS[viewport];
  const announcementCount = readyAnnouncements?.length ?? 0;
  const presentation = resolveWidgetPresentation(config, widgetType);
  let countSummary: string | null = null;
  if (isFeedWidgetType(widgetType)) {
    const visibility = presentation.usesVisibleCount
      ? `visible ${presentation.visibleAtOnce}`
      : 'all visible';
    countSummary = `include up to ${presentation.includeUpTo} · ${visibility}`;
  }

  let announcementSummary: string;
  if (widgetType === 'callout') {
    announcementSummary = 'Callout';
  } else if (content.status === 'ready') {
    const item = FEED_CONTENT[widgetType].item;
    announcementSummary = `${announcementCount} ${item}${announcementCount === 1 ? '' : 's'}`;
  } else if (content.status === 'loading') {
    announcementSummary = 'loading announcements';
  } else {
    announcementSummary = 'announcements unavailable';
  }

  function reloadPreview(): void {
    setFrameReloadKey((key) => key + 1);
    onReloadContent?.();
  }

  if (compact) {
    return (
      <div className="flex h-full min-h-0 flex-col bg-canvas">
        <div
          className="min-h-0 flex-1 overflow-hidden px-2 py-1"
          style={contextStyle(pageContext, customColor)}
        >
          {content.status === 'ready' ? (
            <iframe
              key={frameReloadKey}
              className="block size-full border-0 bg-transparent"
              title="Widget preview"
              sandbox="allow-scripts"
              srcDoc={srcDoc}
            />
          ) : (
            <PreviewStatus content={content} />
          )}
        </div>
      </div>
    );
  }

  return (
    <>
      <div
        className="
          flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-border bg-surface px-3 py-2
          md:px-4
        "
      >
        <SegmentedRadioGroup<PreviewViewport>
          ariaLabel="Preview device width"
          value={viewport}
          compact
          options={(['desktop', 'tablet', 'mobile'] as const).map((id) => ({
            value: id,
            ariaLabel: `${VIEWPORT_LABELS[id]} preview`,
            label: toolbarButton(<ViewportGlyph viewport={id} />, VIEWPORT_LABELS[id]),
          }))}
          onChange={onViewportChange}
        />
        <span className="hidden h-5 w-px bg-border sm:block" aria-hidden="true" />
        <span className="text-micro font-semibold tracking-wider text-muted uppercase">Page</span>
        <SegmentedRadioGroup<PreviewPageContext>
          ariaLabel="Preview page context"
          value={pageContext}
          compact
          options={(['light', 'dark', 'checkerboard', 'custom'] as const).map((id) => ({
            value: id,
            ariaLabel:
              id === 'custom' ? 'Custom page background' : `${CONTEXT_LABELS[id]} preview context`,
            label: CONTEXT_LABELS[id],
          }))}
          onChange={onPageContextChange}
        />
        {pageContext === 'custom' ? (
          <label
            className="
              flex items-center gap-1.5 text-micro font-semibold text-muted
              focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-primary
            "
          >
            <input
              type="color"
              className="size-7 cursor-pointer rounded-control border border-border bg-canvas p-0.5"
              aria-label="Custom page background color"
              value={customColor}
              onChange={(event) => onCustomColorChange(event.target.value)}
            />
            {customColor}
          </label>
        ) : null}
        <button
          type="button"
          className="
            ml-auto flex size-7 cursor-pointer items-center justify-center rounded-control
            text-muted transition-feedback
            hover:bg-canvas hover:text-foreground
            focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary
          "
          title="Reload preview"
          aria-label="Reload preview"
          onClick={reloadPreview}
        >
          <RefreshIcon className="size-4" />
        </button>
      </div>

      <div className="flex-1 overflow-x-auto bg-canvas lg:min-h-0 lg:overflow-y-auto">
        <div className="mx-auto w-max min-w-full">
          <div className="m-3 md:m-5">
            <div className="flex min-h-52 items-start justify-center md:min-h-128">
              <div
                className="shrink-0 transition-all motion-reduce:transition-none"
                style={{ width: `${width}px`, maxWidth: 'none' }}
                data-device-frame
              >
                <div
                  className="
                    overflow-hidden rounded-card border border-border bg-surface shadow-card
                  "
                >
                  <div className="border-b border-border bg-surface px-3 py-2">
                    <div className="flex items-center gap-2 text-micro text-muted">
                      <span className="flex shrink-0 items-center gap-1.5" aria-hidden="true">
                        <span className="size-2.5 rounded-full bg-danger" />
                        <span className="size-2.5 rounded-full bg-warning" />
                        <span className="size-2.5 rounded-full bg-success" />
                      </span>
                      <span
                        className={cn(
                          'min-w-0 flex-1 truncate rounded-full border border-border bg-canvas px-3',
                          'py-1 text-center font-semibold text-foreground',
                        )}
                      >
                        Simulated page · {CONTEXT_LABELS[pageContext].replace('…', '')}
                      </span>
                    </div>
                  </div>
                  <SimulatedPage context={pageContext} customColor={customColor}>
                    {content.status === 'ready' ? (
                      <iframe
                        key={frameReloadKey}
                        className="block h-52 w-full border-0 bg-transparent md:h-64"
                        title="Widget preview"
                        sandbox="allow-scripts"
                        srcDoc={srcDoc}
                      />
                    ) : (
                      <PreviewStatus content={content} />
                    )}
                  </SimulatedPage>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div
        className="
          flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-border bg-surface px-3 py-2
          text-micro text-muted
          md:px-4
        "
      >
        <span>
          <strong className="font-semibold text-foreground">{width}px</strong> frame
        </span>
        <span aria-hidden="true">·</span>
        <span>
          theme:{' '}
          <strong className="font-semibold text-foreground">
            {themeById(config.themeId).label}
          </strong>
        </span>
        <span aria-hidden="true">·</span>
        <span>{announcementSummary}</span>
        {countSummary ? (
          <>
            <span aria-hidden="true">·</span>
            <span>{countSummary}</span>
          </>
        ) : null}
        <span aria-hidden="true">·</span>
        <span>context: {CONTEXT_LABELS[pageContext].replace('…', '').toLowerCase()}</span>
        <span className="ml-auto hidden md:inline">
          scrolls horizontally when the frame is wider than your screen — the preview is never
          squished
        </span>
      </div>
    </>
  );
}
