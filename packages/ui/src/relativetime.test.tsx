import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { RelativeTime } from './components/RelativeTime.js';

// Fixed reference point: noon UTC on 2026-04-21.
const NOW = new Date('2026-04-21T12:00:00Z').getTime();

function renderTime(date: Date | string | number, locale = 'en-US') {
  return render(<RelativeTime date={date} now={NOW} locale={locale} />);
}

function timeElement(text: string | RegExp): HTMLTimeElement {
  const element = screen.getByText(text);
  if (!(element instanceof HTMLTimeElement)) {
    throw new Error(`Expected "${String(text)}" to be a <time> element.`);
  }
  return element;
}

afterEach(() => {
  cleanup();
});

describe('RelativeTime', () => {
  it('renders past relative time inside a time element with datetime and title', () => {
    renderTime(new Date('2026-04-21T10:00:00Z'));

    const element = timeElement('2 hours ago');
    expect(element.getAttribute('datetime')).toBe('2026-04-21T10:00:00.000Z');
    // The title holds the absolute local-time formatting; the exact time
    // depends on the machine timezone, so assert structure loosely.
    expect(element.getAttribute('title')).toContain('2026');
    expect((element.getAttribute('title') ?? '').length).toBeGreaterThan(8);
  });

  it('renders future relative time', () => {
    renderTime(new Date('2026-04-24T12:00:00Z'));
    expect(timeElement('in 3 days').getAttribute('datetime')).toBe('2026-04-24T12:00:00.000Z');
  });

  it('uses natural phrasing for adjacent units (numeric auto)', () => {
    renderTime(new Date('2026-04-20T12:00:00Z'));
    expect(timeElement('yesterday')).toBeTruthy();

    cleanup();
    renderTime(new Date('2026-04-22T12:00:00Z'));
    expect(timeElement('tomorrow')).toBeTruthy();
  });

  it('renders seconds for sub-minute differences and "now" when rounding to zero', () => {
    renderTime(new Date(NOW - 20_000));
    expect(timeElement('20 seconds ago')).toBeTruthy();

    cleanup();
    renderTime(new Date(NOW - 400));
    expect(timeElement('now')).toBeTruthy();
  });

  it('coarsens units with distance', () => {
    renderTime(new Date('2026-04-21T11:20:00Z'));
    expect(timeElement('40 minutes ago')).toBeTruthy();

    cleanup();
    renderTime(new Date('2026-03-21T12:00:00Z'));
    expect(timeElement('last month')).toBeTruthy();

    cleanup();
    renderTime(new Date('2024-04-21T12:00:00Z'));
    expect(timeElement('2 years ago')).toBeTruthy();

    cleanup();
    renderTime(new Date('2026-04-14T12:00:00Z'));
    expect(timeElement('last week')).toBeTruthy();
  });

  it('accepts ISO strings and epoch milliseconds', () => {
    renderTime('2026-04-21T10:00:00Z');
    expect(timeElement('2 hours ago')).toBeTruthy();

    cleanup();
    renderTime(new Date('2026-04-21T10:00:00Z').getTime());
    expect(timeElement('2 hours ago')).toBeTruthy();
  });

  it('passes through a default "now" when not injected', () => {
    render(<RelativeTime date={new Date()} locale="en-US" />);
    expect(timeElement('now')).toBeTruthy();
  });

  it('renders nothing for invalid dates instead of NaN output', () => {
    const { container } = renderTime('not-a-date');
    expect(container.querySelector('time')).toBeNull();
  });
});
