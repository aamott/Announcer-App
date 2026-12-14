/** Worker environment bindings. Configured in wrangler.toml + `wrangler secret put`. */
export interface Env {
  /** Default browser cache TTL (seconds); premium widgets may override per-widget. */
  readonly DEFAULT_CACHE_TTL_SECONDS: string;
  readonly CF_VERSION_METADATA?: { readonly id: string };
  /** Trusted server-side Supabase access (service role). NEVER exposed to clients. */
  readonly SUPABASE_URL?: string;
  readonly SUPABASE_SERVICE_ROLE_KEY?: string;
  /** Deployment switch for PAYG, matching the API worker. Defaults to off. */
  readonly PAYG_ACTIVATED?: string;
}
