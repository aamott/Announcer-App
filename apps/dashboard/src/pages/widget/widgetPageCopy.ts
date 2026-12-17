/**
 * Pure copy + verb derivations for the widget page (plan:widget-page).
 *
 * Kept React-free and clock-injected so the exact status sentence, group meta
 * lines, and contextual row verbs are unit-testable without rendering. The
 * visual spec is plans/ui-overhaul/04-widget-detail.md and mockup/widget*.html.
 */
import type { WidgetStatus } from '@announceit/types';
import type { UpdateAnnouncementInput } from '@announceit/api-client';
import type { AnnouncementGroup } from '../../content/announcementGroups.js';

// ---------------------------------------------------------------------------
// Status line
// ---------------------------------------------------------------------------

/** The leading lifecycle/serve state segment of the status line. */
export interface StatusHeadline {
  readonly text: string;
  /** Semantic tone used for the leading dot/word styling. */
  readonly tone: 'success' | 'warning' | 'danger' | 'muted';
}

/**
 * Derives the leading segment of the plain-language status line.
 *
 * Honesty rules (no domain data exists in the schema yet — the "Live on
 * riverstonebakery.com" mockup segment degrades to the lifecycle/serve facts
 * we actually have):
 * - `active` + a verified browser-embed serve → "● Live" (success).
 * - `active` + no verified serve yet → "● Active" (muted): the lifecycle is
 *   active but the runtime has not served a browser embed, so claiming "Live"
 *   would overstate the evidence. (The guided-setup story owns the unverified
 *   routing; this is the interim seam.)
 * - `draft`/`archived` → factual lifecycle wording; nothing renders publicly.
 *
 * @param status - The widget lifecycle status.
 * @param firstServedAt - First verified browser-embed serve, or null.
 */
export function statusHeadline(status: WidgetStatus, firstServedAt: string | null): StatusHeadline {
  if (status === 'draft') return { text: 'Draft — nothing is showing', tone: 'warning' };
  if (status === 'archived') return { text: 'Archived — nothing is showing', tone: 'muted' };
  if (firstServedAt !== null) return { text: 'Live', tone: 'success' };
  return { text: 'Active — not seen on your site yet', tone: 'muted' };
}

/**
 * Builds the counts segment of the status line: "2 showing, 1 scheduled".
 * Omits zero groups; when nothing is live or scheduled the factual fallback
 * is "nothing showing yet" (drafts may still exist — they are not showing).
 *
 * @param liveCount - Announcements in the Live now group.
 * @param scheduledCount - Announcements in the Scheduled group.
 */
export function countsSummary(liveCount: number, scheduledCount: number): string {
  const parts: string[] = [];
  if (liveCount > 0) parts.push(`${liveCount} showing`);
  if (scheduledCount > 0) parts.push(`${scheduledCount} scheduled`);
  return parts.length > 0 ? parts.join(', ') : 'nothing showing yet';
}

/** Formats a views count for the status line segment ("1,204 views this month"). */
export function viewsSummary(views: number): string {
  return `${views.toLocaleString()} ${views === 1 ? 'view' : 'views'} this month`;
}

// ---------------------------------------------------------------------------
// Contextual row verbs
// ---------------------------------------------------------------------------

/** The one contextual verb each group carries, per the approved design. */
export type RowVerb = 'end-now' | 'publish-now' | 'publish' | 'republish';

export const ROW_VERB_LABELS: Record<RowVerb, string> = {
  'end-now': 'End now',
  'publish-now': 'Publish now',
  publish: 'Publish',
  republish: 'Republish',
};

/** Maps a display group to its contextual row verb. */
export function rowVerbForGroup(group: AnnouncementGroup): RowVerb {
  switch (group) {
    case 'live':
      return 'end-now';
    case 'scheduled':
      return 'publish-now';
    case 'draft':
      return 'publish';
    case 'ended':
      return 'republish';
  }
}

/**
 * Builds the mutation patch a verb applies.
 *
 * - End now: close the window at this instant (exclusive upper bound ⇒ the
 *   item is ended immediately). The published intent flag is preserved.
 * - Publish now (scheduled): drop the future start so the item is live.
 * - Publish (draft): flip the intent flag; any future start window is kept,
 *   so a scheduled-draft honestly lands in Scheduled rather than pretending
 *   to be live.
 * - Republish (ended): clear both bounds and republish — back to Live now.
 *
 * @param verb - The verb being applied.
 * @param now - The instant the verb is applied (epoch ms); injected for tests.
 */
export function rowVerbPatch(verb: RowVerb, now: number): UpdateAnnouncementInput {
  switch (verb) {
    case 'end-now':
      return { endsAt: new Date(now).toISOString() };
    case 'publish-now':
      return { startsAt: null };
    case 'publish':
      return { published: true };
    case 'republish':
      return { published: true, startsAt: null, endsAt: null };
  }
}

// ---------------------------------------------------------------------------
// Row meta lines
// ---------------------------------------------------------------------------

/**
 * Formats the Scheduled group meta line ("Goes live Friday at 8:00 AM") using
 * the viewer's locale. Returns null for missing/invalid starts — callers fall
 * back to the generic updated-relative line.
 *
 * @param startsAt - The scheduling window start (ISO), or null.
 */
export function goesLiveLabel(startsAt: string | null): string | null {
  if (!startsAt) return null;
  const ms = Date.parse(startsAt);
  if (Number.isNaN(ms)) return null;
  const formatted = new Intl.DateTimeFormat(undefined, {
    weekday: 'long',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(ms));
  return `Goes live ${formatted}`;
}

// ---------------------------------------------------------------------------
// Role degradation copy
// ---------------------------------------------------------------------------

/**
 * Plain-language access line for shared widgets (non-owner viewers), rendered
 * under the status line. Owner identity is unavailable to non-owners through
 * the current API (the collaborators endpoint is owner-only and profiles are
 * self-only under RLS), so the line is honest about the access rather than
 * naming an owner we cannot resolve.
 *
 * @param role - The viewer's role on this widget.
 */
export function sharedAccessLine(
  role: 'editor' | 'announcement_manager' | 'viewer',
  genericContent = false,
): string {
  switch (role) {
    case 'editor':
      return 'Shared with you · you can edit the widget';
    case 'announcement_manager':
      return genericContent
        ? 'Shared with you · you can edit content'
        : 'Shared with you · you can manage announcements';
    case 'viewer':
      return 'Shared with you · you can view only';
  }
}
