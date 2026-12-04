/**
 * A single headline metric card (e.g. "Total views"). Presentational only.
 *
 * Shared by both analytics placements so the top-level page and the widget tab
 * render identical metric tiles. Styled with the shared card variant and
 * semantic Tailwind tokens.
 */
import { cardVariants, cn } from '@announceit/ui';

export interface MetricCardProps {
  /** Short metric label, e.g. "Total views". */
  readonly label: string;
  /** Preformatted metric value, e.g. "1,234". */
  readonly value: string;
  /** Optional clarifying hint shown beneath the value. */
  readonly hint?: string;
}

export function MetricCard({ label, value, hint }: MetricCardProps) {
  return (
    <div className={cn(cardVariants(), 'flex flex-col gap-1 shadow-card')}>
      <span className="text-caption text-muted">{label}</span>
      <span className="text-heading/tight font-bold">{value}</span>
      {hint ? <span className="text-caption text-muted">{hint}</span> : null}
    </div>
  );
}
