/** Unit tests for exact and preview-subdomain CORS origin matching. */
import { describe, expect, it } from 'vitest';
import { corsHeaders } from './cors.js';
import type { Env } from './env.js';

function env(allowedOrigins: string): Env {
  return {
    SUPABASE_URL: 'https://db.test',
    SUPABASE_ANON_KEY: 'anon',
    SUPABASE_SERVICE_ROLE_KEY: 'service',
    STRIPE_SECRET_KEY: 'sk_test_x',
    ALLOWED_ORIGINS: allowedOrigins,
    ALLOW_DEV_AUTH: 'false',
  };
}

function allowedOrigin(allowedOrigins: string, requestOrigin: string): string | undefined {
  return corsHeaders(env(allowedOrigins), requestOrigin)['Access-Control-Allow-Origin'];
}

describe('corsHeaders origin matching', () => {
  it('matches exact configured origins', () => {
    expect(
      allowedOrigin(
        'https://develop.announceit-dashboard.pages.dev',
        'https://develop.announceit-dashboard.pages.dev',
      ),
    ).toBe('https://develop.announceit-dashboard.pages.dev');
  });

  it('matches a leading wildcard subdomain without matching the bare domain', () => {
    const allowed = 'https://fallback.example.com,https://*.announceit-dashboard.pages.dev';
    expect(allowedOrigin(allowed, 'https://develop.announceit-dashboard.pages.dev')).toBe(
      'https://develop.announceit-dashboard.pages.dev',
    );
    expect(allowedOrigin(allowed, 'https://abc123.announceit-dashboard.pages.dev')).toBe(
      'https://abc123.announceit-dashboard.pages.dev',
    );
    expect(allowedOrigin(allowed, 'https://announceit-dashboard.pages.dev')).toBe(
      'https://fallback.example.com',
    );
  });

  it('does not match wildcard suffix lookalikes or another scheme', () => {
    const allowed = 'https://fallback.example.com,https://*.announceit-dashboard.pages.dev';
    expect(allowedOrigin(allowed, 'https://evilannounceit-dashboard.pages.dev')).toBe(
      'https://fallback.example.com',
    );
    // eslint-disable-next-line sonarjs/no-clear-text-protocols -- intentional non-HTTPS negative-test input
    expect(allowedOrigin(allowed, 'http://develop.announceit-dashboard.pages.dev')).toBe(
      'https://fallback.example.com',
    );
  });

  it('rejects non-canonical origins that do not round-trip through URL parsing', () => {
    // The matcher only honors origins in canonical form (`new URL(o).origin === o`).
    // Non-canonical shapes — explicit default port, trailing path, trailing
    // slash — must fall back to the first allowed origin rather than match.
    const allowed = 'https://fallback.example.com,https://*.announceit-dashboard.pages.dev';
    expect(allowedOrigin(allowed, 'https://develop.announceit-dashboard.pages.dev:443')).toBe(
      'https://fallback.example.com',
    );
    expect(allowedOrigin(allowed, 'https://develop.announceit-dashboard.pages.dev/')).toBe(
      'https://fallback.example.com',
    );
    expect(allowedOrigin(allowed, 'https://develop.announceit-dashboard.pages.dev/path')).toBe(
      'https://fallback.example.com',
    );
    // Exact-match entries compare raw strings, so a non-canonical exact origin
    // does not match either — it falls back like any other rejection.
    expect(
      allowedOrigin(
        'https://fallback.example.com,https://app.example.com',
        'https://app.example.com:443',
      ),
    ).toBe('https://fallback.example.com');
  });
});

describe('corsHeaders allowed headers', () => {
  it('omits the dev-auth header when ALLOW_DEV_AUTH is off', () => {
    const headers = corsHeaders(env('https://app.example.com'), 'https://app.example.com');
    expect(headers['Access-Control-Allow-Headers']).toBe('Content-Type, Authorization');
  });

  it('advertises X-Dev-User-Id only when ALLOW_DEV_AUTH is enabled', () => {
    const headers = corsHeaders(
      { ...env('https://app.example.com'), ALLOW_DEV_AUTH: 'true' },
      'https://app.example.com',
    );
    expect(headers['Access-Control-Allow-Headers']).toBe(
      'Content-Type, Authorization, X-Dev-User-Id',
    );
  });
});
