/**
 * Widget page header (plan:widget-page): back link, the widget name (H1, wraps
 * safely for long names), ONE plain-language status line, and the
 * Share/Customize/⚙ toolbar in frequency order. No hero, no badges row, no
 * stat tiles — per the approved Layout 2 direction
 * (plans/ui-overhaul/04-widget-detail.md).
 *
 * The status line is composed from pure helpers in `widgetPageCopy.ts`. The
 * restricted variant (view allowance or spending cap reached) replaces the
 * sentence with the warning linking to Billing. Labels collapse to icons on
 * phones; faces stay.
 */
import { Link } from 'react-router-dom';
import type { Role, Widget } from '@announceit/types';
import { cn } from '@announceit/ui';
import { countsSummary, sharedAccessLine, statusHeadline, viewsSummary } from './widgetPageCopy.js';
import { BackArrowIcon, BrushIcon, GearIcon } from './widgetIcons.js';
import { ShareEntry, toolbarButtonClasses } from './ShareEntry.js';

export interface WidgetPageHeaderProps {
  readonly widget: Widget;
  /** The viewer's server-resolved role; null while unresolved (fail closed). */
  readonly role: Role | null;
  readonly liveCount: number;
  readonly scheduledCount: number;
  /** Monthly views when loaded; null omits the segment (best-effort display). */
  readonly views: number | null;
  /** Composite serving restriction (owner-visible only; fails open). */
  readonly restricted: boolean;
  /** True when the included-view allowance is an active restriction. */
  readonly allowanceRestricted: boolean;
  readonly onShareOpen: () => void;
}

/** Tone classes for the leading dot+word of the status sentence. */
const HEADLINE_TONES = {
  success: 'text-success',
  warning: 'text-warning',
  danger: 'text-danger',
  muted: 'text-muted',
} as const;

const statusLinkClasses =
  'text-primary underline decoration-primary/40 underline-offset-2 hover:decoration-primary';

export function WidgetPageHeader({
  widget,
  role,
  liveCount,
  scheduledCount,
  views,
  restricted,
  allowanceRestricted,
  onShareOpen,
}: WidgetPageHeaderProps) {
  const headline = statusHeadline(widget.status, widget.firstServedAt);
  const isOwner = role === 'owner';
  const canDesign = role === 'owner' || role === 'editor';
  // Lifecycle/danger home: owner + editor reach Settings (the settings-page
  // story owns the per-section degradation); announcement managers and
  // viewers never see the gear.
  const canSettings = canDesign;
  const active = widget.status === 'active';

  return (
    <>
      <Link
        to="/widgets"
        className="
          inline-flex items-center gap-1.5 text-caption font-semibold text-muted
          hover:text-foreground
        "
      >
        <BackArrowIcon className="size-4" />
        Widgets
      </Link>

      <div className="mt-3 flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h1 className="m-0 text-heading font-semibold wrap-anywhere text-foreground">
            {widget.name}
          </h1>
          {restricted ? (
            <p className="m-0 mt-1 text-caption text-muted">
              <span className="font-semibold text-warning">⚠ Paused</span>:{' '}
              <span className="font-semibold text-danger">
                {allowanceRestricted
                  ? 'monthly view allowance reached'
                  : 'monthly spending cap reached'}
              </span>
              {' · '}
              <Link to="/billing" className={cn(statusLinkClasses, 'font-semibold')}>
                {allowanceRestricted ? 'Review billing' : 'Review cap'}
              </Link>
            </p>
          ) : (
            <p className="m-0 mt-1 text-caption text-muted">
              <span className={cn('font-semibold', HEADLINE_TONES[headline.tone])}>
                ● {headline.text}
              </span>
              {active && widget.type === 'announcement' ? (
                <>
                  {' · '}
                  {countsSummary(liveCount, scheduledCount)}
                </>
              ) : null}
              {views !== null ? (
                <>
                  {' · '}
                  <Link to={`/analytics?widget=${widget.id}`} className={statusLinkClasses}>
                    {viewsSummary(views)}
                  </Link>
                </>
              ) : null}
            </p>
          )}
          {/* Access context for shared widgets (non-owner roles). Owner identity
              is unavailable through the current API, so the line states the
              access rather than naming the owner. */}
          {role && role !== 'owner' ? (
            <p
              className="
                m-0 mt-2 inline-flex items-center gap-1.5 rounded-control bg-info/10 px-2 py-1
                text-micro font-semibold text-info
              "
            >
              {sharedAccessLine(role, widget.type === 'callout')}
            </p>
          ) : null}
        </div>

        <div className="flex items-center gap-2">
          {isOwner ? <ShareEntry widgetId={widget.id} onOpen={onShareOpen} /> : null}
          {canDesign ? (
            <Link
              to={`/widgets/${widget.id}/design`}
              className={toolbarButtonClasses}
              aria-label="Customize design"
            >
              <BrushIcon className="size-4" />
              <span className="max-sm:hidden">Customize</span>
            </Link>
          ) : null}
          {canSettings ? (
            <Link
              to={`/widgets/${widget.id}/settings`}
              aria-label="Widget settings"
              className={cn(toolbarButtonClasses, 'size-9 shrink-0 px-0 text-muted')}
            >
              <GearIcon className="size-5" />
            </Link>
          ) : null}
        </div>
      </div>
    </>
  );
}
