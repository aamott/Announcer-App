/**
 * Cloudflare Turnstile slot for the dashboard auth + public forms (WP-15).
 *
 * Source of truth: `plans/features/security.md` ("Turnstile" — required on
 * signup, login, password reset, and public endpoints).
 *
 * CONTRACT (shared with WP-06 Auth, which renders this slot on the auth forms):
 *   - Renders the Cloudflare Turnstile widget for a given `action` and calls
 *     `onToken(token)` when the challenge is solved. WP-06 forms forward that
 *     token to Supabase as `options.captchaToken` when present.
 *   - Server verification is performed by `verifyTurnstile` in `apps/api`.
 *   - DEV / NO SITE KEY: renders an accessible no-op that immediately emits the
 *     sentinel {@link TURNSTILE_BYPASS_TOKEN} so flows are never blocked locally.
 *     The server util likewise bypasses when its secret is unset, keeping the two
 *     halves consistent. NEVER hard-crash when the key is absent.
 *
 * Accessibility: the slot is a labelled group; the bypass note is announced via a
 * polite live region. Styling is via Tailwind utilities (no inline CSS), mobile-first.
 */
import { useEffect, useRef, type ReactElement } from 'react';
import { cn } from '@announceit/ui';

/**
 * Turnstile action names used by Phase 1 auth + public forms. These mirror the
 * auth form call sites (`signup`/`signin`/`password_reset`) plus `public` for the
 * widget-runtime/public surfaces. The value is passed to Cloudflare for
 * analytics/scoping only.
 */
export type TurnstileAction = 'signup' | 'signin' | 'password_reset' | 'public';

/** Sentinel token emitted in dev / when no site key is configured. */
export const TURNSTILE_BYPASS_TOKEN = 'dev-bypass-token';

export interface TurnstileSlotProps {
  /** Turnstile action (analytics/scoping); which auth/public action it guards. */
  readonly action: TurnstileAction;
  /** Called with the solved token (or the bypass token in dev). */
  readonly onToken: (token: string) => void;
  /** Called when the challenge errors (clear any previously emitted token). */
  readonly onError?: () => void;
  /** Called when a previously solved token expires. */
  readonly onExpire?: () => void;
  /**
   * Site key override. Defaults to `import.meta.env.VITE_TURNSTILE_SITE_KEY`.
   * When empty/undefined the slot renders the dev bypass.
   */
  readonly siteKey?: string;
  /** Optional extra class on the wrapper for layout composition. */
  readonly className?: string;
}

interface TurnstileRenderOptions {
  readonly sitekey: string;
  readonly action?: string;
  readonly callback?: (token: string) => void;
  readonly 'error-callback'?: () => void;
  readonly 'expired-callback'?: () => void;
}

interface TurnstileApi {
  render(el: HTMLElement, opts: TurnstileRenderOptions): string;
  remove(widgetId: string): void;
  reset(widgetId?: string): void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const TURNSTILE_SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js';

/** Module-level loader so the Turnstile script is injected at most once. */
let scriptPromise: Promise<TurnstileApi> | null = null;

/**
 * Ensures the Cloudflare Turnstile script is loaded and resolves with its API.
 * Resolves immediately if `window.turnstile` already exists (e.g. in tests).
 */
function loadTurnstile(): Promise<TurnstileApi> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Turnstile requires a browser environment'));
  }
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise<TurnstileApi>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = TURNSTILE_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => {
      if (window.turnstile) resolve(window.turnstile);
      else reject(new Error('Turnstile script loaded but window.turnstile is missing'));
    };
    script.onerror = () => {
      scriptPromise = null;
      reject(new Error('Failed to load the Turnstile script'));
    };
    document.head.appendChild(script);
  });
  return scriptPromise;
}

/** Resolves the effective site key (prop overrides env). */
function resolveSiteKey(explicit?: string): string {
  if (explicit !== undefined) return explicit;
  return import.meta.env.VITE_TURNSTILE_SITE_KEY ?? '';
}

/**
 * Renders the Turnstile challenge, or a dev bypass when no site key is set.
 *
 * @param props - {@link TurnstileSlotProps}.
 */
export function TurnstileSlot(props: TurnstileSlotProps): ReactElement {
  const { action, onToken, onError, onExpire, siteKey, className } = props;
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Keep latest callbacks in refs so re-renders never re-mount the widget.
  const onTokenRef = useRef(onToken);
  const onErrorRef = useRef(onError);
  const onExpireRef = useRef(onExpire);
  onTokenRef.current = onToken;
  onErrorRef.current = onError;
  onExpireRef.current = onExpire;

  const effectiveKey = resolveSiteKey(siteKey);
  const bypass = effectiveKey.length === 0;

  // Dev bypass: emit the sentinel token once per action so callers can proceed.
  useEffect(() => {
    if (!bypass) return;
    onTokenRef.current(TURNSTILE_BYPASS_TOKEN);
  }, [bypass, action]);

  // Real challenge: load the script and render the widget.
  useEffect(() => {
    if (bypass) return;
    let cancelled = false;
    let widgetId: string | null = null;

    loadTurnstile()
      .then((turnstile) => {
        if (cancelled || !containerRef.current) return;
        widgetId = turnstile.render(containerRef.current, {
          sitekey: effectiveKey,
          action,
          callback: (token: string) => onTokenRef.current(token),
          'error-callback': () => onErrorRef.current?.(),
          'expired-callback': () => onExpireRef.current?.(),
        });
      })
      .catch(() => {
        // Loading/render failure must not crash the form; surface via onError.
        if (!cancelled) onErrorRef.current?.();
      });

    return () => {
      cancelled = true;
      if (widgetId && window.turnstile) {
        try {
          window.turnstile.remove(widgetId);
        } catch {
          // Best-effort cleanup; ignore if the widget is already gone.
        }
      }
    };
  }, [bypass, effectiveKey, action]);

  // min-height reserves space so the form doesn't jump when the widget loads.
  const wrapperClass = cn('flex min-h-16 flex-col gap-2', className);

  if (bypass) {
    return (
      <div className={wrapperClass} role="group" aria-label="Security challenge">
        <p
          className="
            rounded-control border border-dashed border-border bg-surface px-3 py-2 text-caption
            text-muted
          "
          role="status"
        >
          Security challenge skipped in development.
        </p>
      </div>
    );
  }

  return (
    <div className={wrapperClass} role="group" aria-label="Security challenge">
      <div
        ref={containerRef}
        className="flex w-full justify-start"
        data-testid="turnstile-widget"
      />
    </div>
  );
}
