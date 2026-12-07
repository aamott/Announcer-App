/**
 * Boundary-instant tests for the announcement grouping derivation: exactly at
 * the start (live), exactly at the end (ended), null combinations, and the
 * documented unpublished-after-live limitation.
 */
import { describe, expect, it } from 'vitest';
import {
  ANNOUNCEMENT_GROUP_ORDER,
  announcementGroupOf,
  groupAnnouncements,
  type GroupableAnnouncement,
} from './announcementGroups.js';

const NOW = Date.parse('2030-06-15T12:00:00Z');
const BEFORE = '2030-06-15T11:00:00Z';
const AFTER = '2030-06-15T13:00:00Z';
const EXACT = '2030-06-15T12:00:00Z';

function item(
  published: boolean,
  startsAt: string | null,
  endsAt: string | null,
): GroupableAnnouncement {
  return { published, startsAt, endsAt };
}

describe('announcementGroupOf', () => {
  it('groups a published null-window row as live (backward compatible)', () => {
    expect(announcementGroupOf(item(true, null, null), NOW)).toBe('live');
  });

  it('groups an unpublished null-window row as draft (backward compatible)', () => {
    expect(announcementGroupOf(item(false, null, null), NOW)).toBe('draft');
  });

  it('is live exactly at the start instant (inclusive lower bound)', () => {
    expect(announcementGroupOf(item(true, EXACT, null), NOW)).toBe('live');
  });

  it('is ended exactly at the end instant (exclusive upper bound)', () => {
    expect(announcementGroupOf(item(true, null, EXACT), NOW)).toBe('ended');
  });

  it('is scheduled when published with a future start', () => {
    expect(announcementGroupOf(item(true, AFTER, null), NOW)).toBe('scheduled');
  });

  it('is live when published with a past start and no end', () => {
    expect(announcementGroupOf(item(true, BEFORE, null), NOW)).toBe('live');
  });

  it('is live inside a bounded window', () => {
    expect(announcementGroupOf(item(true, BEFORE, AFTER), NOW)).toBe('live');
  });

  it('is ended when the end passed, even while still published', () => {
    // Automatic end does not flip the intent flag; the passed window decides.
    expect(announcementGroupOf(item(true, BEFORE, BEFORE), NOW)).toBe('ended');
  });

  it('is ended when the end passed on an unpublished row (not a draft)', () => {
    // Ended precedence: a passed end window closes the item out regardless of
    // the published flag, so it never lands back in Drafts.
    expect(announcementGroupOf(item(false, null, BEFORE), NOW)).toBe('ended');
  });

  it('groups a scheduled item with a future end as scheduled', () => {
    expect(announcementGroupOf(item(true, AFTER, '2030-06-20T00:00:00Z'), NOW)).toBe('scheduled');
  });

  it('groups unpublished with a future start as draft, not scheduled', () => {
    // Scheduled requires the published intent; a draft with a future start is
    // still a draft until published.
    expect(announcementGroupOf(item(false, AFTER, null), NOW)).toBe('draft');
  });

  it('groups manually unpublished-after-live as draft (documented limitation)', () => {
    // The model cannot distinguish unpublished-after-live from never-published
    // while the end window has not passed; the locked rule is Drafts.
    expect(announcementGroupOf(item(false, BEFORE, AFTER), NOW)).toBe('draft');
    expect(announcementGroupOf(item(false, BEFORE, null), NOW)).toBe('draft');
  });

  it('prefers ended over scheduled for degenerate rows (end passed before start)', () => {
    // Inverted windows are rejected at write time, but if one ever exists the
    // passed end wins so the row can never appear as upcoming content.
    expect(announcementGroupOf(item(true, AFTER, BEFORE), NOW)).toBe('ended');
  });

  it('treats unparseable bounds as absent rather than throwing', () => {
    expect(announcementGroupOf(item(true, 'not-a-date', null), NOW)).toBe('live');
  });
});

describe('groupAnnouncements', () => {
  it('buckets every item into exactly one group, preserving order', () => {
    const items = [
      { id: 'live', ...item(true, null, null) },
      { id: 'scheduled', ...item(true, AFTER, null) },
      { id: 'draft', ...item(false, null, null) },
      { id: 'ended', ...item(true, BEFORE, BEFORE) },
      { id: 'live-2', ...item(true, BEFORE, AFTER) },
    ];
    const grouped = groupAnnouncements(items, NOW);
    expect(grouped.live.map((a) => a.id)).toEqual(['live', 'live-2']);
    expect(grouped.scheduled.map((a) => a.id)).toEqual(['scheduled']);
    expect(grouped.draft.map((a) => a.id)).toEqual(['draft']);
    expect(grouped.ended.map((a) => a.id)).toEqual(['ended']);
    const total =
      grouped.live.length + grouped.scheduled.length + grouped.draft.length + grouped.ended.length;
    expect(total).toBe(items.length);
  });

  it('exposes the canonical display order live/scheduled/draft/ended', () => {
    expect(ANNOUNCEMENT_GROUP_ORDER).toEqual(['live', 'scheduled', 'draft', 'ended']);
  });
});
