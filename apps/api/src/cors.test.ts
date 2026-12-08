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
    PAYG_CENTS_PER_VIEW: '0.05',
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
    expect(allowedOrigin(allowed, 'http://develop.announceit-dashboard.pages.dev')).toBe(
      'https://fallback.example.com',
    );
  });
});
