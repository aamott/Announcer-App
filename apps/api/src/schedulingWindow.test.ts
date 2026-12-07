/**
 * Unit tests for the scheduling-window validation rule: inverted windows are
 * rejected (including the zero-length boundary), either bound may be null
 * independently, and unparseable timestamps fail loudly.
 */
import { describe, expect, it } from 'vitest';
import {
  assertValidSchedulingWindow,
  SchedulingWindowError,
  validateSchedulingWindow,
} from './schedulingWindow.js';

describe('validateSchedulingWindow', () => {
  it('accepts both bounds null (pre-scheduling backward-compatible row)', () => {
    expect(validateSchedulingWindow(null, null)).toEqual({ ok: true });
  });

  it('accepts undefined bounds as unbounded (omitted patch fields)', () => {
    expect(validateSchedulingWindow(undefined, undefined)).toEqual({ ok: true });
  });

  it('accepts a null start with a set end independently', () => {
    expect(validateSchedulingWindow(null, '2030-01-01T00:00:00Z')).toEqual({ ok: true });
  });

  it('accepts a set start with a null end independently', () => {
    expect(validateSchedulingWindow('2030-01-01T00:00:00Z', null)).toEqual({ ok: true });
  });

  it('accepts a well-formed forward window', () => {
    expect(validateSchedulingWindow('2030-01-01T00:00:00Z', '2030-01-02T00:00:00Z')).toEqual({
      ok: true,
    });
  });

  it('rejects an inverted window (endsAt before startsAt)', () => {
    const result = validateSchedulingWindow('2030-01-02T00:00:00Z', '2030-01-01T00:00:00Z');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.message).toMatch(/endsAt must be after startsAt/);
  });

  it('rejects the zero-length boundary (endsAt equal to startsAt)', () => {
    // The serving window is half-open [start, end), so equality can never be
    // live; the database CHECK uses strict `>` as well.
    const instant = '2030-01-01T00:00:00Z';
    expect(validateSchedulingWindow(instant, instant).ok).toBe(false);
  });

  it('rejects inverted windows across timezone-equivalent representations', () => {
    // Same instant expressed two ways must compare by time, not string.
    const result = validateSchedulingWindow('2030-01-01T01:00:00+01:00', '2030-01-01T00:00:00Z');
    expect(result.ok).toBe(false);
  });

  it('rejects unparseable startsAt', () => {
    const result = validateSchedulingWindow('not-a-date', null);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.message).toMatch(/startsAt/);
  });

  it('rejects unparseable endsAt', () => {
    const result = validateSchedulingWindow(null, 'not-a-date');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.message).toMatch(/endsAt/);
  });
});

describe('assertValidSchedulingWindow', () => {
  it('does not throw for valid windows', () => {
    expect(() => assertValidSchedulingWindow(null, null)).not.toThrow();
    expect(() =>
      assertValidSchedulingWindow('2030-01-01T00:00:00Z', '2030-01-02T00:00:00Z'),
    ).not.toThrow();
  });

  it('throws a 400 SchedulingWindowError for inverted windows', () => {
    try {
      assertValidSchedulingWindow('2030-01-02T00:00:00Z', '2030-01-01T00:00:00Z');
      expect.unreachable('expected inverted window to throw');
    } catch (error) {
      expect(error).toBeInstanceOf(SchedulingWindowError);
      expect((error as SchedulingWindowError).status).toBe(400);
    }
  });
});
