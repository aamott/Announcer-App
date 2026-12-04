import { describe, expect, it } from 'vitest';
import {
  classifyView,
  DEFAULT_FRAUD_CONFIG,
  FraudGuard,
  isBotUserAgent,
  signalFromRequest,
  type ViewSignal,
} from './fraud.js';

const baseSignal = (overrides: Partial<ViewSignal> = {}): ViewSignal => ({
  widgetId: 'w1',
  ip: '203.0.113.10',
  userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0',
  now: 1_000_000,
  ...overrides,
});

describe('isBotUserAgent', () => {
  it('flags missing or blank user agents', () => {
    expect(isBotUserAgent(null)).toBe(true);
    expect(isBotUserAgent(undefined)).toBe(true);
    expect(isBotUserAgent('   ')).toBe(true);
  });

  it('flags known automation signatures', () => {
    for (const ua of [
      'curl/8.4.0',
      'python-requests/2.31',
      'Googlebot/2.1 (+http://www.google.com/bot.html)',
      'Mozilla/5.0 (X11; Linux x86_64) HeadlessChrome/120',
      'node-fetch/1.0',
      'Go-http-client/1.1',
    ]) {
      expect(isBotUserAgent(ua), ua).toBe(true);
    }
  });

  it('does not flag ordinary browsers', () => {
    expect(isBotUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1')).toBe(
      false,
    );
    expect(isBotUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) Mobile/15E148')).toBe(false);
  });
});

describe('classifyView', () => {
  it('counts a clean first view from a real browser as billable', () => {
    const decision = classifyView([], baseSignal());
    expect(decision).toEqual({ billable: true, reasons: [] });
  });

  it('flags bot signatures (and does not count them)', () => {
    const decision = classifyView([], baseSignal({ userAgent: 'curl/8.4.0' }));
    expect(decision.billable).toBe(false);
    expect(decision.reasons).toContain('bot_signature');
  });

  it('flags rapid repeats within the configured gap', () => {
    const now = 1_000_000;
    // Prior view 500ms ago, gap < rapidRepeatMs (2000ms).
    const decision = classifyView([now - 500], baseSignal({ now }));
    expect(decision.billable).toBe(false);
    expect(decision.reasons).toContain('rapid_repeat');
  });

  it('allows a repeat once the rapid-repeat gap has elapsed', () => {
    const now = 1_000_000;
    const decision = classifyView(
      [now - DEFAULT_FRAUD_CONFIG.rapidRepeatMs - 1],
      baseSignal({ now }),
    );
    expect(decision.billable).toBe(true);
  });

  it('flags a traffic spike when the window is saturated', () => {
    const now = 1_000_000;
    // spikeMaxInWindow prior timestamps, all inside the window, spaced beyond the
    // rapid-repeat gap so only the spike reason fires.
    const prior = Array.from(
      { length: DEFAULT_FRAUD_CONFIG.spikeMaxInWindow },
      (_, i) => now - 3_000 - i * 10,
    );
    const decision = classifyView(prior, baseSignal({ now }));
    expect(decision.reasons).toContain('spike');
    expect(decision.reasons).not.toContain('rapid_repeat');
    expect(decision.billable).toBe(false);
  });

  it('ignores stale timestamps outside the spike window', () => {
    const now = 1_000_000;
    const stale = Array.from(
      { length: DEFAULT_FRAUD_CONFIG.spikeMaxInWindow },
      () => now - DEFAULT_FRAUD_CONFIG.spikeWindowMs - 1,
    );
    const decision = classifyView(stale, baseSignal({ now }));
    expect(decision.billable).toBe(true);
  });
});

describe('FraudGuard', () => {
  it('lets distinct clients through but blocks a hammering client', () => {
    const guard = new FraudGuard();
    // First view from client A: billable.
    expect(guard.guard(baseSignal({ ip: 'a', now: 0 })).billable).toBe(true);
    // Immediate repeat from A: rapid_repeat.
    expect(guard.guard(baseSignal({ ip: 'a', now: 100 })).billable).toBe(false);
    // Different client B at the same instant: billable.
    expect(guard.guard(baseSignal({ ip: 'b', now: 100 })).billable).toBe(true);
  });

  it('trips the spike guard under sustained flooding from one client', () => {
    const guard = new FraudGuard({
      ...DEFAULT_FRAUD_CONFIG,
      spikeMaxInWindow: 5,
      rapidRepeatMs: 0,
    });
    const reasonsSeen = new Set<string>();
    for (let i = 0; i < 20; i += 1) {
      // 1s apart to avoid rapid_repeat (rapidRepeatMs=0 disables it anyway).
      const decision = guard.guard(baseSignal({ ip: 'flood', now: i * 1_000 }));
      decision.reasons.forEach((r) => reasonsSeen.add(r));
    }
    expect(reasonsSeen.has('spike')).toBe(true);
  });

  it('keeps separate history per widget+ip key', () => {
    const guard = new FraudGuard();
    expect(guard.guard(baseSignal({ widgetId: 'w1', ip: 'x', now: 0 })).billable).toBe(true);
    // Same ip, different widget -> independent history -> still billable.
    expect(guard.guard(baseSignal({ widgetId: 'w2', ip: 'x', now: 0 })).billable).toBe(true);
  });
});

describe('signalFromRequest', () => {
  it('extracts ip + user agent from headers', () => {
    const req = new Request('https://widgets.test/widget/w1', {
      headers: {
        'CF-Connecting-IP': '198.51.100.7',
        'User-Agent': 'Mozilla/5.0 Chrome/120',
      },
    });
    const signal = signalFromRequest(req, 'w1', 42);
    expect(signal).toEqual({
      widgetId: 'w1',
      ip: '198.51.100.7',
      userAgent: 'Mozilla/5.0 Chrome/120',
      now: 42,
    });
  });

  it('ignores client-controlled X-Forwarded-For (no fallback)', () => {
    const req = new Request('https://widgets.test/widget/w1', {
      headers: { 'X-Forwarded-For': '203.0.113.5, 70.41.3.18' },
    });
    expect(signalFromRequest(req, 'w1', 0).ip).toBeNull();
  });

  it('treats a missing user agent as a (bot) signal', () => {
    const req = new Request('https://widgets.test/widget/w1');
    const signal = signalFromRequest(req, 'w1', 0);
    expect(isBotUserAgent(signal.userAgent)).toBe(true);
  });
});
