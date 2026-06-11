import type { ReactNode } from 'react';
import styles from './StatusMessage.module.css';

export type StatusTone = 'info' | 'success' | 'warning' | 'error';

export interface StatusMessageProps {
  readonly tone?: StatusTone;
  readonly children: ReactNode;
}

/** Consistent feedback block for loading/error/success/permission states. */
export function StatusMessage({ tone = 'info', children }: StatusMessageProps) {
  return (
    <div className={`${styles.message} ${styles[tone]}`} role={tone === 'error' ? 'alert' : 'status'}>
      {children}
    </div>
  );
}
