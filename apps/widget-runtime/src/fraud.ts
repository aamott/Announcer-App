/**
 * View-fraud guards for the widget runtime (WP-15).
 *
 * Source of truth: `plans/features/security.md` ("View Fraud Protection").
 * Before a delivered widget view is counted as billable, it is screened for:
 *   - rapid repeated requests (same client hammering the endpoint),
 *   - abnormal traffic spikes (too many requests in a short window),
 *   - known bot signatures (non-browser user agents / missing UA).
 *
 * Design notes:
 *   - The decision logic ({@link classifyView}, {@link isBotUserAgent}) is PURE so
 *     it is trivially unit-testable with controlled inputs.
 *   - {@link FraudGuard} layers per-isolate, in-memory rate state on top of the
 *     pure logic. Cloudflare Worker isolates are short-lived, so this is a
 *     best-effort first line of defence; serving-cap enforcement
 *     (`@announceit/billing`) remains the authoritative billing protection
 *     (plans/features/billing-payg.md).
 *   - A blocked view is NOT counted as billable, but content is still served — we
 *     never punish a real visitor for a fraud signal, we only protect billing.
 *   - Phase 3 owns advanced fraud scoring / geo-anomaly detection; this module
 *     intentionally implements only the Phase 1 heuristics above.
 */

/** Signals extracted from an incoming widget request used to screen a view. */
export interface ViewSignal {
  /** Public widget identifier being requested. */
  readonly widgetId: string;
  /** Best-effort client IP (e.g. CF-Connecting-IP), or `null` if unavailable. */
  readonly ip: string | null;
  /** Request User-Agent header, or `null` if absent. */
  readonly userAgent: string | null;
  /** Request time as epoch milliseconds (injected for testability). */
  readonly now: number;
}

/** Why a view was flagged. A billable view has an empty reason list. */
type FraudReason = 'rapid_repeat' | 'spike' | 'bot_signature';

/** Outcome of screening a single view. */
export interface FraudDecision {
  /** Whether this view should count toward billable usage. */
  readonly billable: boolean;
  /** All fraud signals that fired (empty when billable). */
  readonly reasons: readonly FraudReason[];
}

/** Tunable thresholds for the fraud heuristics. */
export interface FraudGuardConfig {
  /** Minimum gap (ms) between two views from the same client before the second
   *  is treated as a rapid repeat. */
  readonly rapidRepeatMs: number;
  /** Sliding window (ms) over which a spike is measured. */
  readonly spikeWindowMs: number;
  /** Max prior views from the same client within the window before a spike fires. */
  readonly spikeMaxInWindow: number;
  /** Hard cap on stored timestamps per client key (memory safety). */
  readonly historyCap: number;
}

/**
 * Default Phase 1 thresholds. Conservative on purpose — they catch obvious abuse
 * (scripts, hammering, headless bots) without flagging ordinary repeat visits.
 */
export const DEFAULT_FRAUD_CONFIG: FraudGuardConfig = {
  rapidRepeatMs: 2_000,
  spikeWindowMs: 60_000,
  spikeMaxInWindow: 60,
  historyCap: 200,
};

/**
 * Known non-browser / automation user-agent fragments. Matched case-insensitively
 * as substrings. Intentionally conservative to avoid flagging real browsers.
 */
const BOT_SIGNATURE =
  /(bot|crawl|spider|slurp|curl|wget|python-requests|httpclient|aiohttp|okhttp|headless|phantomjs|puppeteer|playwright|scrapy|libwww|java\/|go-http-client|node-fetch|axios\/)/i;

/**
 * Returns whether a User-Agent looks like an automated / non-browser client.
 *
 * A missing or blank UA is treated as suspicious because real embedded widgets
 * run inside browsers that always send a UA.
 *
 * @param userAgent - The request User-Agent header, or `null`.
 * @returns `true` when the UA matches a known bot signature or is empty.
 */
export function isBotUserAgent(userAgent: string | null | undefined): boolean {
  if (userAgent === null || userAgent === undefined) return true;
  const trimmed = userAgent.trim();
  if (trimmed.length === 0) return true;
  return BOT_SIGNATURE.test(trimmed);
}

/**
 * Pure screening of a single view against prior activity for the same client.
 *
 * This function performs no I/O and mutates nothing; callers supply the prior
 * counted timestamps for the client so the result is deterministic.
 *
 * @param priorTimestamps - Ascending epoch-ms timestamps of prior requests from
 *   the same client key (typically maintained by {@link FraudGuard}).
 * @param signal - The current request's screening signals.
 * @param config - Heuristic thresholds.
 * @returns A {@link FraudDecision}; `billable` is `false` if any reason fired.
 */
export function classifyView(
  priorTimestamps: readonly number[],
  signal: ViewSignal,
  config: FraudGuardConfig = DEFAULT_FRAUD_CONFIG,
): FraudDecision {
  const reasons: FraudReason[] = [];

  // Bot signatures are independent of history.
  if (isBotUserAgent(signal.userAgent)) {
    reasons.push('bot_signature');
  }

  // Rapid repeat: the most recent prior request is too close in time.
  const last = priorTimestamps[priorTimestamps.length - 1];
  if (last !== undefined && signal.now - last < config.rapidRepeatMs) {
    reasons.push('rapid_repeat');
  }

  // Spike: too many prior requests fall inside the sliding window.
  const inWindow = priorTimestamps.reduce(
    (count, t) => (signal.now - t < config.spikeWindowMs ? count + 1 : count),
    0,
  );
  if (inWindow >= config.spikeMaxInWindow) {
    reasons.push('spike');
  }

  return { billable: reasons.length === 0, reasons };
}

/** Hard cap on distinct client keys tracked in memory to prevent isolate OOM under floods. */
const MAX_TRACKED_CLIENTS = 10_000;

/**
 * Stateful, per-isolate fraud guard.
 *
 * Maintains a bounded sliding-window history of request timestamps per
 * `widget|ip` key and screens each new view with {@link classifyView}. Every
 * attempt (billable or not) is recorded so floods still trip the spike guard.
 */
export class FraudGuard {
  private readonly history = new Map<string, number[]>();

  constructor(private readonly config: FraudGuardConfig = DEFAULT_FRAUD_CONFIG) {}

  /** Builds the per-client history key. */
  private keyFor(signal: ViewSignal): string {
    return `${signal.widgetId}|${signal.ip ?? 'unknown'}`;
  }

  /**
   * Screens a view and updates internal history.
   *
   * @param signal - The current request's screening signals.
   * @returns The {@link FraudDecision} for this view.
   */
  guard(signal: ViewSignal): FraudDecision {
    const key = this.keyFor(signal);
    const prior = this.history.get(key) ?? [];
    const decision = classifyView(prior, signal, this.config);

    // Record this attempt, prune stale entries, and cap memory per key and overall.
    const pruned = prior.filter((t) => signal.now - t < this.config.spikeWindowMs);
    pruned.push(signal.now);
    if (pruned.length > this.config.historyCap) {
      pruned.splice(0, pruned.length - this.config.historyCap);
    }
    this.history.delete(key);
    if (this.history.size >= MAX_TRACKED_CLIENTS) {
      const oldest = this.history.keys().next().value;
      if (oldest !== undefined) this.history.delete(oldest);
    }
    this.history.set(key, pruned);

    return decision;
  }

  /** Clears all tracked history (primarily for tests). */
  reset(): void {
    this.history.clear();
  }
}

/**
 * Extracts screening signals from an incoming request.
 *
 * @param request - The incoming widget request.
 * @param widgetId - The resolved widget id.
 * @param now - Current epoch ms (defaults to `Date.now()`; injectable for tests).
 */
export function signalFromRequest(
  request: Request,
  widgetId: string,
  now: number = Date.now(),
): ViewSignal {
  // CF-Connecting-IP is set by Cloudflare on every worker request and cannot be
  // spoofed through the edge. No X-Forwarded-For fallback: it is client-controlled
  // and would let an attacker rotate IPs per request, defeating per-IP heuristics.
  const ip = request.headers.get('CF-Connecting-IP');
  return {
    widgetId,
    ip: ip?.split(',')[0]?.trim() || null,
    userAgent: request.headers.get('User-Agent'),
    now,
  };
}
