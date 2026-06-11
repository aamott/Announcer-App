/**
 * A single headline metric card (e.g. "Total views"). Presentational only.
 *
 * Shared by both analytics placements so the top-level page and the widget tab
 * render identical metric tiles. No inline CSS — styling lives in the module.
 */
import styles from './MetricCard.module.css';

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
    <div className={styles.card}>
      <span className={styles.label}>{label}</span>
      <span className={styles.value}>{value}</span>
      {hint ? <span className={styles.hint}>{hint}</span> : null}
    </div>
  );
}
