/**
 * Turnstile mount point — placeholder owned by WP-15 (Security).
 *
 * WP-06 deliberately does NOT implement Cloudflare Turnstile. It renders this
 * slot on every auth form and wires the form to consume a token via the
 * {@link TurnstileSlotProps.onToken} callback. WP-15 will replace the body of
 * this component with the real Turnstile widget (using `VITE_TURNSTILE_SITE_KEY`)
 * without changing the prop contract below.
 *
 * Contract for WP-15:
 *  - Render the Turnstile widget for the given {@link TurnstileSlotProps.action}.
 *  - Call `onToken(token)` once a token is issued (and again after refresh).
 *  - Call `onExpire()` when a token expires so the form can clear it.
 *  - Call `onError(error)` on a challenge failure.
 *  - The form treats a missing token as acceptable in dev; in production WP-15's
 *    server-side verification (and gating) enforces it.
 */
import styles from './TurnstileSlot.module.css';

/** The auth action a Turnstile challenge protects (drives WP-15 analytics/config). */
export type TurnstileAction = 'signup' | 'signin' | 'password_reset';

export interface TurnstileSlotProps {
  /** Which auth action this challenge guards. */
  readonly action: TurnstileAction;
  /** Invoked with a fresh Turnstile token when the challenge succeeds. */
  readonly onToken: (token: string) => void;
  /** Optional: invoked when the issued token expires. */
  readonly onExpire?: () => void;
  /** Optional: invoked when the challenge errors. */
  readonly onError?: (error: Error) => void;
}

/**
 * Placeholder slot. Renders an empty, labelled mount container so WP-15 can
 * attach the Turnstile widget by `data-turnstile-action` without restructuring
 * the forms. Intentionally renders no interactive content in Phase 1 / WP-06.
 */
export function TurnstileSlot({ action }: TurnstileSlotProps) {
  // NOTE(WP-15): mount the Turnstile widget here and invoke onToken/onExpire/onError.
  return <div className={styles.slot} data-turnstile-action={action} aria-hidden="true" />;
}
