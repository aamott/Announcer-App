/**
 * Shared grouping derivation for announcement lists (plan:announcement-scheduling).
 *
 * One pure, tested helper assigns every announcement to exactly one of the
 * four display groups — Live now / Scheduled / Drafts / Ended — consumed by
 * the widget page and the Content hub. Pure of React and clocks (the caller
 * passes `now`) so boundary instants are unit-testable.
 *
 * ## Derivation rules (locked)
 *
 * Inputs are the `published` intent flag plus the half-open scheduling window
 * [startsAt, endsAt) — the exact same fields the runtime serving filter uses,
 * so the groups agree with what is actually served. Precedence order:
 *
 * 1. **Ended** — `endsAt` is set and `now >= endsAt` (the end instant itself
 *    is already ended, matching the exclusive serving bound). This is checked
 *    FIRST and regardless of `published`: once the end window passes, the item
 *    cannot be served again without editing the window, so it is never a
 *    draft/scheduled/live row.
 * 2. **Drafts** — `published` is false (and not ended). IMPORTANT LIMITATION:
 *    the model carries no "was ever live" fact, so a manually
 *    unpublished-after-live item is indistinguishable from a never-published
 *    draft while its end window has not passed. Both are grouped as Drafts —
 *    a deliberately simple rule: unpublished means back-to-draft until the
 *    end window closes the item out. This is the documented derivation the
 *    spec asked for in place of an impossible distinction.
 * 3. **Scheduled** — published, `startsAt` set, and `now < startsAt`.
 * 4. **Live now** — published with a null/past start and no passed end. This
 *    is exactly the runtime serving condition, so "Live now" means live.
 *
 * Boundary instants are consistent with serving: exactly at `startsAt` the
 * item is Live (inclusive), exactly at `endsAt` it is Ended (exclusive).
 */

/** The four display groups, in canonical display order. */
export type AnnouncementGroup = 'live' | 'scheduled' | 'draft' | 'ended';

/** Canonical display order for rendering group sections. */
export const ANNOUNCEMENT_GROUP_ORDER: readonly AnnouncementGroup[] = [
  'live',
  'scheduled',
  'draft',
  'ended',
];

/** Human-facing group labels keyed by group. */
export const ANNOUNCEMENT_GROUP_LABELS: Record<AnnouncementGroup, string> = {
  live: 'Live now',
  scheduled: 'Scheduled',
  draft: 'Drafts',
  ended: 'Ended',
};

/** Minimal shape the derivation consumes; `Announcement` satisfies it structurally. */
export interface GroupableAnnouncement {
  readonly published: boolean;
  readonly startsAt: string | null;
  readonly endsAt: string | null;
}

function parseTime(iso: string | null): number | null {
  if (iso === null) return null;
  const ms = Date.parse(iso);
  // Unparseable bounds are treated as absent here (display grouping must not
  // throw); the runtime fails closed on the serving path instead.
  return Number.isNaN(ms) ? null : ms;
}

/**
 * Assigns one announcement to its display group.
 *
 * @param item - The published flag plus scheduling window fields.
 * @param now - The reference instant (epoch ms); injected for deterministic tests.
 */
export function announcementGroupOf(item: GroupableAnnouncement, now: number): AnnouncementGroup {
  const start = parseTime(item.startsAt);
  const end = parseTime(item.endsAt);

  // 1. Ended: the end instant itself is already ended (exclusive bound).
  if (end !== null && now >= end) return 'ended';
  // 2. Draft: unpublished and not ended (see limitation note in the module doc).
  if (!item.published) return 'draft';
  // 3. Scheduled: published with a future start.
  if (start !== null && now < start) return 'scheduled';
  // 4. Live now: the exact runtime serving condition.
  return 'live';
}

/** Announcements bucketed by group; every input appears in exactly one bucket. */
export interface GroupedAnnouncements<T> {
  readonly live: readonly T[];
  readonly scheduled: readonly T[];
  readonly draft: readonly T[];
  readonly ended: readonly T[];
}

/**
 * Buckets announcements into the four groups, preserving input order within
 * each bucket (callers pre-sort by their display ordering).
 *
 * @param items - The announcements to group.
 * @param now - The reference instant (epoch ms); injected for deterministic tests.
 */
export function groupAnnouncements<T extends GroupableAnnouncement>(
  items: readonly T[],
  now: number,
): GroupedAnnouncements<T> {
  const grouped: { -readonly [K in keyof GroupedAnnouncements<T>]: T[] } = {
    live: [],
    scheduled: [],
    draft: [],
    ended: [],
  };
  for (const item of items) {
    grouped[announcementGroupOf(item, now)].push(item);
  }
  return grouped;
}
