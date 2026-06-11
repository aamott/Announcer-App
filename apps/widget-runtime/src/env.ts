/** Worker environment bindings. Configured in wrangler.toml + `wrangler secret put`. */
export interface Env {
  /** Default browser cache TTL (seconds); premium widgets may override per-widget. */
  readonly DEFAULT_CACHE_TTL_SECONDS: string;
  /** Trusted server-side Supabase access (service role). NEVER exposed to clients. */
  readonly SUPABASE_URL?: string;
  readonly SUPABASE_SERVICE_ROLE_KEY?: string;
  /**
   * PAYG rate in cents per view (mirrors the API worker). Used by the spending-cap
   * guard (WP-15) to estimate accrued PAYG spend when deciding restricted state.
   * Optional: when unset, a safe default is used.
   */
  readonly PAYG_CENTS_PER_VIEW?: string;
}

/** Parsed PAYG rate (cents per view) with a safe default matching the API worker. */
export function paygCentsPerView(env: Env): number {
  const n = Number.parseFloat(env.PAYG_CENTS_PER_VIEW ?? '');
  return Number.isFinite(n) && n >= 0 ? n : 0.05;
}
