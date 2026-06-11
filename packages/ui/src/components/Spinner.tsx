import styles from './Spinner.module.css';

export interface SpinnerProps {
  readonly label?: string;
}

/** Accessible loading indicator. */
export function Spinner({ label = 'Loading' }: SpinnerProps) {
  return <div className={styles.spinner} role="status" aria-label={label} />;
}
