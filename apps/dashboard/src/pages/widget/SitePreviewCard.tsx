/**
 * "On your site now" side-rail preview card (plan:widget-page), rendered by
 * the page only at ≥1024px. Read-only: the same shared renderer contract the
 * runtime serves. Unrestricted content comes from the Live now group — i.e.
 * exactly the runtime serving rule (published AND inside the [startsAt, endsAt)
 * window), derived through `groupAnnouncements` rather than duplicating the
 * comparison logic — capped by the widget's `maxItems`. A billing-restricted
 * active widget instead models the runtime's blank/owner-copy restricted state.
 *
 * The document renders inside a sandboxed iframe (no scripts), so the widget's
 * custom CSS can never restyle the dashboard. Owners/editors get the Customize
 * link; announcement managers and viewers get the explanatory note instead
 * (hide-never-disable). Owner identity is unavailable to non-owners through
 * the current API, so the note honestly says "the widget owner".
 */
import { useMemo, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { Announcement, Widget } from '@announceit/types';
import { groupAnnouncements } from '../../content/announcementGroups.js';
import {
  buildPreviewDocument,
  buildRestrictedPreviewDocument,
  type PreviewAnnouncement,
} from '../../widgets/designer/preview.js';
import { normalizeMaxItems } from '../../widgets/designer/config.js';
import { BrushIcon } from './widgetIcons.js';

export interface SitePreviewCardProps {
  readonly widget: Widget;
  readonly announcements: readonly Announcement[];
  /** Whether the viewer may customize the design (owner/editor). */
  readonly canDesign: boolean;
  /** Owner-visible billing serving restriction; false when status is unavailable (fail-open). */
  readonly restricted: boolean;
}

/**
 * Selects what the runtime would serve right now: the Live now group in feed
 * order (the dashboard query already orders by sort_order then recency),
 * capped by maxItems. Pure so it is unit-testable.
 */
export function selectLivePreviewContent(
  widget: Widget,
  announcements: readonly Announcement[],
  now: number,
): PreviewAnnouncement[] {
  // Non-active widgets render nothing publicly — the honest preview is empty.
  if (widget.status !== 'active') return [];
  const live = groupAnnouncements(announcements, now).live;
  const cap = normalizeMaxItems(widget.config.maxItems ?? null);
  const selected = cap === null ? live : live.slice(0, cap);
  return selected.map(({ title, content }) => ({ title, content }));
}

/**
 * Builds the iframe document for the state the runtime would serve now. An
 * active restricted widget never serves its normal feed; lifecycle-inactive
 * widgets take precedence over billing state, matching the runtime branch order.
 */
export function buildSitePreviewDocument(
  widget: Widget,
  announcements: readonly Announcement[],
  now: number,
  restricted: boolean,
): string {
  if (restricted && widget.status === 'active') {
    return buildRestrictedPreviewDocument(widget.config.restrictedMessage);
  }
  const content = selectLivePreviewContent(widget, announcements, now);
  return buildPreviewDocument(widget.config, content);
}

export function SitePreviewCard({
  widget,
  announcements,
  canDesign,
  restricted,
}: SitePreviewCardProps) {
  const srcDoc = useMemo(
    () => buildSitePreviewDocument(widget, announcements, Date.now(), restricted),
    [widget, announcements, restricted],
  );

  let statusIndicator: ReactNode = null;
  if (widget.status === 'active') {
    statusIndicator = restricted ? (
      <span className="text-warning">● paused</span>
    ) : (
      <span className="text-success">● live</span>
    );
  }

  return (
    <div className="rounded-card border border-border bg-surface p-3">
      <p className="m-0 mb-2 flex items-center justify-between text-micro font-semibold text-muted">
        <span>On your site now</span>
        {statusIndicator}
      </p>
      {/*
       * Fixed-height frame: the iframe cannot report content height across the
       * sandbox, so the rail shows a stable viewport into the embed.
       */}
      <iframe
        className="block h-56 w-full rounded-control border border-border bg-canvas"
        title="Preview of the live widget embed"
        sandbox=""
        srcDoc={srcDoc}
      />
      {canDesign ? (
        <Link
          to={`/widgets/${widget.id}/design`}
          className="
            mt-2.5 inline-flex items-center gap-1 text-micro font-semibold text-primary
            hover:underline
          "
        >
          <BrushIcon className="size-3.5" />
          Customize design
        </Link>
      ) : (
        <span className="mt-2.5 inline-flex items-center gap-1 text-micro font-semibold text-muted">
          Preview only — the widget owner controls the design
        </span>
      )}
    </div>
  );
}
