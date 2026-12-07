/**
 * Cloudflare Turnstile slot for dashboard auth forms.
 *
 * The slot makes the challenge lifecycle visible: script/challenge loading,
 * ready-for-input, solved, expired, and load/error states are distinct in both
 * the DOM (`data-turnstile-state`) and the rendered UI. A missing site key is a
 * development-only bypass; in production it is a visible configuration error
 * and never emits a token.
 */
import { useEffect, useRef, useState, type ReactElement } from 'react';
import { Button, cn } from '@announceit/ui';

/**
 * Turnstile action names used by Phase 1 auth + public forms. These mirror the
 * auth form call sites (`signup`/`signin`/`password_reset`) plus `public` for
 * future public surfaces. The value is passed to Cloudflare for analytics only.
 */
export type TurnstileAction = 'signup' | 'signin' | 'password_reset' | 'public';

/** Sentinel token emitted only by the explicitly non-production development bypass. */
export const TURNSTILE_BYPASS_TOKEN = 'dev-bypass-token';

/** Programmatic lifecycle exposed on the slot wrapper as `data-turnstile-state`. */
export type TurnstileState =
  | 'loading'
  | 'ready'
  | 'solved'
  | 'error'
  | 'expired'
  | 'bypass'
  | 'unconfigured';

type TurnstileMode = 'challenge' | 'bypass' | 'unconfigured';

/** Resolves the render mode without embedding production config in component state. */
export function resolveTurnstileMode(siteKey: string, isDevelopment: boolean): TurnstileMode {
  if (siteKey.length > 0) return 'challenge';
  return isDevelopment ? 'bypass' : 'unconfigured';
}

/**
 * Whether submitting now would omit a required challenge token without a clear
 * error state. Load-error is deliberately submittable: the warning is visible
 * and Supabase remains the enforcement authority, matching the auth state matrix.
 */
export function isTurnstileSubmissionBlocked(
  state: TurnstileState,
  token: string | undefined,
): boolean {
  if (token) return false;
  return state !== 'error' && state !== 'bypass';
}

export interface TurnstileSlotProps {
  /** Turnstile action (analytics/scoping); which auth/public action it guards. */
  readonly action: TurnstileAction;
  /** Called with the solved token (or the bypass token in development). */
  readonly onToken: (token: string) => void;
  /** Called when the challenge errors (clear any previously emitted token). */
  readonly onError?: () => void;
  /** Called when a previously solved token expires. */
  readonly onExpire?: () => void;
  /** Called whenever the visible/programmatic lifecycle state changes. */
  readonly onStateChange?: (state: TurnstileState) => void;
  /**
   * Site key override. Defaults to `import.meta.env.VITE_TURNSTILE_SITE_KEY`.
   * When empty in development the slot renders the explicit bypass; when empty
   * in production it renders an unconfigured error instead of emitting a token.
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
      if (window.turnstile) {
        resolve(window.turnstile);
      } else {
        scriptPromise = null;
        reject(new Error('Turnstile script loaded but window.turnstile is missing'));
      }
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
 * Renders the Turnstile challenge, or the explicit non-production bypass when
 * no site key is configured in development.
 *
 * @param props - {@link TurnstileSlotProps}.
 */
export function TurnstileSlot(props: TurnstileSlotProps): ReactElement {
  const { action, onToken, onError, onExpire, onStateChange, siteKey, className } = props;
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Keep latest callbacks in refs so re-renders never re-mount the widget.
  const onTokenRef = useRef(onToken);
  const onErrorRef = useRef(onError);
  const onExpireRef = useRef(onExpire);
  const onStateChangeRef = useRef(onStateChange);
  onTokenRef.current = onToken;
  onErrorRef.current = onError;
  onExpireRef.current = onExpire;
  onStateChangeRef.current = onStateChange;

  const effectiveKey = resolveSiteKey(siteKey);
  const mode = resolveTurnstileMode(effectiveKey, import.meta.env.DEV);
  const initialState: TurnstileState = mode === 'challenge' ? 'loading' : mode;
  const [state, setState] = useState<TurnstileState>(initialState);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    onStateChangeRef.current?.(state);
  }, [state]);

  // Development bypass: visible, explicit, and never available in production.
  useEffect(() => {
    if (mode !== 'bypass') return;
    setState('bypass');
    onTokenRef.current(TURNSTILE_BYPASS_TOKEN);
  }, [mode, action]);

  // Production misconfiguration is loud and never emits a fallback token.
  useEffect(() => {
    if (mode !== 'unconfigured') return;
    setState('unconfigured');
    onErrorRef.current?.();
  }, [mode, action]);

  // Real challenge: load the script and render the widget. `attempt` backs the
  // visible retry path by fully remounting the challenge after its cleanup.
  useEffect(() => {
    if (mode !== 'challenge') return;
    let cancelled = false;
    let widgetId: string | null = null;

    const fail = () => {
      if (cancelled) return;
      setState('error');
      onErrorRef.current?.();
    };

    setState('loading');
    loadTurnstile()
      .then((turnstile) => {
        if (cancelled || !containerRef.current) return;
        try {
          setState('ready');
          widgetId = turnstile.render(containerRef.current, {
            sitekey: effectiveKey,
            action,
            callback: (token: string) => {
              if (cancelled) return;
              setState('solved');
              onTokenRef.current(token);
            },
            'error-callback': fail,
            'expired-callback': () => {
              if (cancelled) return;
              setState('expired');
              onExpireRef.current?.();
            },
          });
        } catch {
          fail();
        }
      })
      .catch(fail);

    return () => {
      cancelled = true;
      if (widgetId && window.turnstile) {
        try {
          window.turnstile.remove(widgetId);
        } catch {
          // Best-effort cleanup; the widget may already have removed itself.
        }
      }
    };
  }, [mode, effectiveKey, action, attempt]);

  // min-height reserves space so the form doesn't jump when the widget loads.
  const wrapperClass = cn('flex min-h-16 flex-col gap-2', className);

  if (mode === 'bypass') {
    return (
      <div
        className={wrapperClass}
        role="group"
        aria-label="Security challenge"
        data-turnstile-state="bypass"
      >
        <p
          className="
            rounded-control border border-dashed border-warning bg-warning-subtle px-3 py-2
            text-caption text-foreground
          "
          role="status"
        >
          <strong className="font-semibold">Development-only security bypass.</strong> Turnstile is
          not configured; never use this bypass in production.
        </p>
      </div>
    );
  }

  if (mode === 'unconfigured') {
    return (
      <div
        className={wrapperClass}
        role="group"
        aria-label="Security challenge"
        data-turnstile-state="unconfigured"
      >
        <div
          className="
            rounded-control border border-danger bg-danger-subtle px-3 py-2 text-caption
            text-foreground
          "
          role="alert"
        >
          <strong className="font-semibold text-danger">Security check is not configured.</strong>{' '}
          Authentication cannot safely continue until this deployment is fixed.
        </div>
      </div>
    );
  }

  return (
    <div
      className={wrapperClass}
      role="group"
      aria-label="Security challenge"
      data-turnstile-state={state}
    >
      {state === 'loading' ? (
        <div
          className="
            flex min-h-16 items-center gap-3 rounded-control border border-border bg-canvas px-3
            text-caption text-muted
          "
          role="status"
        >
          <span
            aria-hidden="true"
            className="h-5 w-24 animate-pulse rounded-control bg-surface-hover"
          />
          Loading security check…
        </div>
      ) : null}

      <div
        ref={containerRef}
        className={state === 'loading' || state === 'error' || state === 'expired' ? 'hidden' : ''}
        data-testid="turnstile-widget"
      />

      {state === 'ready' ? <p className="sr-only">Complete the security check.</p> : null}
      {state === 'solved' ? (
        <p className="text-caption text-success" role="status">
          Security check complete.
        </p>
      ) : null}

      {state === 'expired' ? (
        <div
          className="
            rounded-control border border-warning bg-warning-subtle px-3 py-2 text-caption
            text-foreground
          "
          role="alert"
        >
          <strong className="font-semibold text-warning">Security check expired.</strong> Retry it
          before continuing.
          <Button
            type="button"
            variant="secondary"
            className="mt-2"
            onClick={() => setAttempt((n) => n + 1)}
          >
            Retry security check
          </Button>
        </div>
      ) : null}

      {state === 'error' ? (
        <div
          className="
            rounded-control border border-danger bg-danger-subtle px-3 py-2 text-caption
            text-foreground
          "
          role="alert"
        >
          <strong className="font-semibold text-danger">Security check did not load.</strong> You
          can still try to continue; the server will decide whether authentication is allowed.
          <Button
            type="button"
            variant="secondary"
            className="mt-2"
            onClick={() => setAttempt((n) => n + 1)}
          >
            Retry security check
          </Button>
        </div>
      ) : null}
    </div>
  );
}
