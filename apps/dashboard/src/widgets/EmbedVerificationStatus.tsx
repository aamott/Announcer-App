/**
 * Factual browser-embed serve verification backed by `Widget.firstServedAt`.
 *
 * This module owns the single fresh/stale/verified state machine used by both
 * compact settings/status surfaces and guided setup. A null value means the
 * runtime has not served an active payload for a browser-originated embed
 * request; a timestamp reports that first verified serve without claiming
 * installation on a particular page or successful client rendering.
 */
import { AlertBanner, Button, RelativeTime, cn } from '@announceit/ui';

export const EMBED_VERIFICATION_STALE_AFTER_MS = 5 * 60 * 1000;

export type EmbedVerificationState =
  | {
      readonly phase: 'verified';
      readonly firstServedAt: string;
    }
  | {
      readonly phase: 'fresh' | 'stale';
      readonly elapsedMs: number;
    };

export interface DeriveEmbedVerificationStateInput {
  readonly firstServedAt: string | null;
  /** Epoch milliseconds when install-and-verify waiting started. */
  readonly waitingSince?: number | null;
  readonly now?: number;
  readonly staleAfterMs?: number;
}

/**
 * Derives the canonical verification phase. Staleness is measured from the
 * guided install attempt, never from a poll count, and verification is terminal.
 */
export function deriveEmbedVerificationState({
  firstServedAt,
  waitingSince = null,
  now = Date.now(),
  staleAfterMs = EMBED_VERIFICATION_STALE_AFTER_MS,
}: DeriveEmbedVerificationStateInput): EmbedVerificationState {
  if (firstServedAt !== null) {
    return { phase: 'verified', firstServedAt };
  }
  const elapsedMs = waitingSince === null ? 0 : Math.max(0, now - waitingSince);
  return {
    phase: elapsedMs >= staleAfterMs ? 'stale' : 'fresh',
    elapsedMs,
  };
}

export interface EmbedVerificationStatusProps {
  readonly firstServedAt: string | null;
  /** Compact keeps the pre-existing settings copy; setup renders the focus-mode states. */
  readonly variant?: 'compact' | 'setup';
  readonly waitingSince?: number | null;
  readonly lastCheckedAt?: number | null;
  readonly onCheckNow?: (() => void) | undefined;
}

/** Compact, locale-aware timestamp formatting for the first verified embed serve. */
export function formatFirstServedAt(firstServedAt: string): string {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(firstServedAt));
}

function waitingCopy(elapsedMs: number): string {
  const minutes = Math.max(1, Math.round(elapsedMs / 60_000));
  return `waiting about ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`;
}

function LastChecked({ lastCheckedAt }: { readonly lastCheckedAt: number | null | undefined }) {
  if (!lastCheckedAt) return null;
  return (
    <>
      Last checked <RelativeTime date={lastCheckedAt} />
    </>
  );
}

function VerifiedSetupCard({ firstServedAt }: { readonly firstServedAt: string }) {
  return (
    <div className="rounded-card border border-border bg-surface p-3 text-left shadow-card">
      <div className="flex items-center gap-3">
        <span className="relative flex size-2.5 shrink-0">
          <span
            aria-hidden="true"
            className="
              absolute inline-flex size-full rounded-full bg-success opacity-60
              motion-safe:animate-ping
            "
          />
          <span className="relative inline-flex size-2.5 rounded-full bg-success" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="m-0 text-caption font-semibold text-foreground">
            This widget is being served
          </p>
          <p className="m-0 mt-0.5 text-micro text-muted">
            First detected{' '}
            <time dateTime={firstServedAt}>{formatFirstServedAt(firstServedAt)}</time> ·
            verification is permanent
          </p>
        </div>
      </div>
    </div>
  );
}

function SetupVerificationStatus({
  firstServedAt,
  waitingSince = null,
  lastCheckedAt = null,
  onCheckNow,
}: Omit<EmbedVerificationStatusProps, 'variant'>) {
  const state = deriveEmbedVerificationState({ firstServedAt, waitingSince });

  if (state.phase === 'verified') {
    return <VerifiedSetupCard firstServedAt={state.firstServedAt} />;
  }

  const stale = state.phase === 'stale';
  return (
    <section
      className={cn(
        'rounded-card border bg-surface p-4 shadow-card md:p-5',
        stale ? 'border-warning' : 'border-border',
      )}
      aria-labelledby={stale ? 'setup-stale-title' : 'setup-listening-title'}
      aria-live="polite"
    >
      <div className="flex items-start gap-3">
        {stale ? (
          <span
            aria-hidden="true"
            className="
              mt-1 flex size-5 shrink-0 items-center justify-center rounded-full border
              border-warning text-micro font-bold text-warning
            "
          >
            !
          </span>
        ) : (
          <span className="relative mt-1 flex size-3 shrink-0">
            <span
              aria-hidden="true"
              className="
                absolute inline-flex size-full rounded-full bg-primary opacity-60
                motion-safe:animate-ping
              "
            />
            <span className="relative inline-flex size-3 rounded-full bg-primary" />
          </span>
        )}
        <div className="min-w-0 flex-1">
          {stale ? (
            <>
              <p className="m-0 text-micro font-semibold tracking-wide text-warning uppercase">
                Still waiting
              </p>
              <h2
                id="setup-stale-title"
                className="m-0 mt-1 text-heading font-semibold text-foreground"
              >
                We haven’t seen the widget yet.
              </h2>
              <p className="m-0 mt-2 text-body text-muted">
                That’s common, and it’s usually one small placement or publishing detail. Check the
                causes below in order — no need to redo everything.
              </p>
            </>
          ) : (
            <>
              <h2
                id="setup-listening-title"
                className="m-0 text-title font-semibold text-foreground"
              >
                Waiting for your widget to appear on your site…
              </h2>
              <p className="m-0 mt-1 text-caption text-muted">
                We’ll notice automatically. When you return to this tab, we check again right away.
              </p>
              <div className="mt-4 rounded-control border border-border bg-canvas px-3 py-2.5">
                <p className="m-0 text-caption font-semibold text-foreground">What happens next</p>
                <ol className="m-0 mt-1.5 list-decimal space-y-1 pl-5 text-caption text-muted">
                  <li>Open the published page in another tab or on your phone.</li>
                  <li>Come back here — the tab-return re-check runs immediately.</li>
                  <li>Once the widget serve is seen, setup completes by itself.</li>
                </ol>
              </div>
            </>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-3">
            {onCheckNow ? (
              <Button variant={stale ? 'primary' : 'secondary'} onClick={onCheckNow}>
                Check now
              </Button>
            ) : null}
            <span className="text-micro text-muted">
              <LastChecked lastCheckedAt={lastCheckedAt} />
              {stale ? ` · ${waitingCopy(state.elapsedMs)}` : ''}
              {stale ? ' · returning to this tab re-checks immediately' : ''}
            </span>
          </div>
          <p className="m-0 mt-3 text-micro text-muted">
            Verification means the runtime served this active widget to a browser-originated embed
            request. It does not prove installation in a particular location or successful
            client-side rendering.
          </p>
        </div>
      </div>
    </section>
  );
}

export function EmbedVerificationStatus({
  firstServedAt,
  variant = 'compact',
  waitingSince = null,
  lastCheckedAt = null,
  onCheckNow,
}: EmbedVerificationStatusProps) {
  if (variant === 'setup') {
    return (
      <SetupVerificationStatus
        firstServedAt={firstServedAt}
        waitingSince={waitingSince}
        lastCheckedAt={lastCheckedAt}
        onCheckNow={onCheckNow}
      />
    );
  }

  if (firstServedAt === null) {
    return (
      <AlertBanner tone="info" title="Embed serve not verified yet">
        The runtime has not served this active widget to a browser-originated embed request yet.
        Install the snippet on a published page, then visit that page.
      </AlertBanner>
    );
  }

  return (
    <AlertBanner tone="success" title="Embed serve verified">
      The runtime first served this active widget to a browser-originated embed request on{' '}
      <time dateTime={firstServedAt}>{formatFirstServedAt(firstServedAt)}</time>. This verifies the
      embed serve path; it does not prove installation on a particular page or successful
      client-side rendering.
    </AlertBanner>
  );
}
