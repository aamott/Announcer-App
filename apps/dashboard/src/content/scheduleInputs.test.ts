import { afterEach, describe, expect, it } from 'vitest';
import {
  dateInputToEndOfDayIso,
  isoToDateInput,
  isoToLocalDateTimeInput,
  localDateTimeInputToIso,
} from './scheduleInputs.js';

describe('local date and time input conversions', () => {
  it('round-trips a local datetime through its ISO instant', () => {
    const local = new Date(2026, 5, 4, 8, 15);

    expect(localDateTimeInputToIso('2026-06-04T08:15')).toBe(local.toISOString());
    expect(isoToLocalDateTimeInput(local.toISOString())).toBe('2026-06-04T08:15');
  });

  it('returns empty or null for missing and malformed values', () => {
    expect(isoToLocalDateTimeInput(null)).toBe('');
    expect(isoToLocalDateTimeInput('not-an-instant')).toBe('');
    expect(localDateTimeInputToIso('')).toBeNull();
    expect(localDateTimeInputToIso('not-a-local-datetime')).toBeNull();
    expect(localDateTimeInputToIso('2026-02-31T08:15')).toBeNull();
    expect(localDateTimeInputToIso('2026-06-04T25:15')).toBeNull();
    expect(localDateTimeInputToIso('2026-06-04T08:60')).toBeNull();
    expect(isoToDateInput(null)).toBe('');
    expect(isoToDateInput('not-an-instant')).toBe('');
    expect(dateInputToEndOfDayIso('')).toBeNull();
    expect(dateInputToEndOfDayIso('2026-6-04')).toBeNull();
    expect(dateInputToEndOfDayIso('2026-02-31')).toBeNull();
    expect(dateInputToEndOfDayIso('2025-02-29')).toBeNull();
  });

  it('maps an exclusive local midnight back to the date shown through', () => {
    const nextDayAtMidnight = new Date(2026, 5, 5).toISOString();

    expect(isoToDateInput(nextDayAtMidnight)).toBe('2026-06-04');
    expect(dateInputToEndOfDayIso('2026-06-04')).toBe(nextDayAtMidnight);
  });
});

describe('date end conversion across daylight saving time', () => {
  const originalTimezone = process.env.TZ;

  afterEach(() => {
    if (originalTimezone === undefined) delete process.env.TZ;
    else process.env.TZ = originalTimezone;
  });

  it('uses the next local midnight rather than adding 24 hours', () => {
    process.env.TZ = 'America/Denver';

    // Denver advances from 01:59 to 03:00 on March 8, 2026. The exclusive
    // end is local midnight on March 9, only 23 hours after March 8 midnight.
    const end = dateInputToEndOfDayIso('2026-03-08');

    expect(end).toBe('2026-03-09T06:00:00.000Z');
    expect(isoToDateInput(end)).toBe('2026-03-08');
    expect(localDateTimeInputToIso('2026-03-08T02:30')).toBeNull();
  });

  it('uses the next local midnight when clocks fall back', () => {
    process.env.TZ = 'America/Denver';

    // Denver repeats 01:00–01:59 on November 1, 2026. The exclusive end is
    // still the next wall-clock midnight, 25 hours after November 1 midnight.
    const end = dateInputToEndOfDayIso('2026-11-01');

    expect(end).toBe('2026-11-02T07:00:00.000Z');
    expect(isoToDateInput(end)).toBe('2026-11-01');
  });
});
