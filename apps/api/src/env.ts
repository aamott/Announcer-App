/** API worker environment. Secrets via `wrangler secret put`; vars in wrangler.toml. */
export interface Env {
  readonly SUPABASE_URL: string;
  readonly SUPABASE_ANON_KEY: string;
  readonly SUPABASE_SERVICE_ROLE_KEY: string;
  readonly STRIPE_SECRET_KEY: string;
  /**
   * Stripe webhook signing secret (`whsec_...`) for POST /billing/webhook.
   * Required in production; when unset the webhook endpoint returns 500 so
   * unsigned/unverifiable events are never processed. Set via `wrangler secret put`.
   */
  readonly STRIPE_WEBHOOK_SECRET?: string;
  /** Enable after Checkout, the customer portal, and the webhook are configured. */
  readonly HOSTED_BILLING_ENABLED?: string;
  readonly ALLOWED_ORIGINS: string;
  readonly WIDGET_INVITATIONS_ENABLED?: string;
  readonly AGENT_MCP_ENABLED?: string;
  readonly AGENT_OAUTH_RESOURCE?: string;
  readonly OAUTH_KV?: KVNamespace;
  readonly OAUTH_PROVIDER?: import('@cloudflare/workers-oauth-provider').OAuthHelpers;
  readonly AGENT_MCP_SIGNING_KEY?: string;
  readonly AGENT_MCP_RATE_LIMIT?: { limit(input: { key: string }): Promise<{ success: boolean }> };
  readonly WIDGET_RUNTIME_URL?: string;
  /** Deployment switch for PAYG. Omit or set to "false" until reporting is ready. */
  readonly PAYG_ACTIVATED?: string;
  /** When "true", allows the X-Dev-User-Id header to stand in for auth (dev only). */
  readonly ALLOW_DEV_AUTH: string;
  /**
   * Cloudflare Turnstile secret (WP-15). Used server-side to verify Turnstile
   * tokens on auth-adjacent / public endpoints. Optional: when unset (dev),
   * verification is bypassed; when set, it is ENFORCED. Set via `wrangler secret put`.
   */
  readonly TURNSTILE_SECRET_KEY?: string;
  /**
   * Resend API key (WP-14). Optional: when unset, collaboration emails no-op
   * (the transport falls back to NoopTransport). Set via `wrangler secret put`.
   */
  readonly RESEND_API_KEY?: string;
  /** Default "from" address for outbound email; required for real sends. */
  readonly EMAIL_FROM?: string;
  /**
   * Public dashboard base URL used to build collaboration links (e.g. the invite
   * accept URL). Falls back to the first allowed origin when unset.
   */
  readonly DASHBOARD_URL?: string;
}

/** Resolves the dashboard base URL for building user-facing links. */
export function dashboardUrl(env: Env): string {
  if (env.DASHBOARD_URL?.trim()) return env.DASHBOARD_URL.trim().replace(/\/$/, '');
  const firstOrigin = env.ALLOWED_ORIGINS.split(',')
    .map((o) => o.trim())
    .filter(Boolean)[0];
  return (firstOrigin ?? 'http://localhost:5173').replace(/\/$/, '');
}
