/// <reference types="vite/client" />

interface ImportMetaEnv {
  // Optional at runtime: the dashboard deliberately degrades to signed-out
  // when public Supabase config is absent (tests or an unconfigured dev shell).
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_ANON_KEY?: string;
  readonly VITE_API_BASE_URL?: string;
  /** Origin of the widget-runtime worker used to build embed snippets (WP-07). */
  readonly VITE_WIDGET_RUNTIME_URL?: string;
  readonly VITE_DEV_USER_ID?: string;
  readonly VITE_AGENT_OAUTH_ENABLED?: string;
  readonly VITE_TURNSTILE_SITE_KEY?: string;
  readonly VITE_SENTRY_DSN?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
