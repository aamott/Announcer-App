/**
 * Factual browser-embed serve verification backed by `Widget.firstServedAt`.
 * A null value means the runtime has not served an active payload for a
 * browser-originated embed request; a timestamp reports that first verified
 * serve without claiming installation on a particular page or client render.
 */
import { AlertBanner } from '@announceit/ui';

export interface EmbedVerificationStatusProps {
  readonly firstServedAt: string | null;
}

/** Compact, locale-aware timestamp formatting for the first verified embed serve. */
export function formatFirstServedAt(firstServedAt: string): string {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(firstServedAt));
}

export function EmbedVerificationStatus({ firstServedAt }: EmbedVerificationStatusProps) {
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
