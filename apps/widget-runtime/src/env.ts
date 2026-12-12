import { parsePaygCentsPerView } from '@announceit/billing';

/** Worker environment bindings. Configured in wrangler.toml + `wrangler secret put`. */
export interface Env {
  /** Default browser cache TTL (seconds); premium widgets may override per-widget. */
  readonly DEFAULT_CACHE_TTL_SECONDS: string;
  /** Trusted server-side Supabase access (service role). NEVER exposed to clients. */
  readonly SUPABASE_URL?: string;
  readonly SUPABASE_SERVICE_ROLE_KEY?: string;
  /**
   * PAYG rate in cents per view (mirrors the API worker). Used by the
   * serving-restriction guard (WP-15) to estimate accrued PAYG spend.
   * Optional: when unset, a safe default is used.
   */
  readonly PAYG_CENTS_PER_VIEW?: string;
  /** Deployment switch for PAYG, matching the API worker. Defaults to off. */
  readonly PAYG_ACTIVATED?: string;
}

/** Parsed PAYG rate (cents per view) with a safe default matching the API worker. */
export function paygCentsPerView(env: Env): number {
  // Pure parser shared with the API worker; both enforce the same rate.
  return parsePaygCentsPerView(env.PAYG_CENTS_PER_VIEW);
}
