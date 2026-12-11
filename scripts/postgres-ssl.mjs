/**
 * TLS posture for direct PostgreSQL operations scripts.
 *
 * Hosted Supabase Postgres certificates are signed by Supabase's public root
 * CA rather than a system-trusted CA. Pin that public CA for Supabase hosts so
 * certificate AND hostname verification remain enabled; other non-loopback
 * hosts use node-postgres' verified default (`ssl: true` in pg 8+). Loopback
 * Postgres — the local Supabase CLI database — does not support TLS and is the
 * only exception. Never expose a blanket no-verify path: these scripts handle
 * the database password and service-role payloads.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
// Public CA certificate, not a secret. Source: Supabase Database Settings /
// SSL Configuration download (prod-ca-2021.crt, expires 2031-04-26).
const SUPABASE_CA = readFileSync(
  path.resolve(here, '../supabase/certificates/prod-ca-2021.crt'),
  'utf8',
);

/** True when the PostgreSQL URL targets a loopback host. */
export function isLoopbackPostgresUrl(connectionString) {
  return /^(postgres(?:ql)?:\/\/[^@]*@)(127\.0\.0\.1|localhost|\[::1\])(?::\d+)?\//.test(
    connectionString,
  );
}

function hostnameOf(connectionString) {
  try {
    return new URL(connectionString).hostname.toLowerCase();
  } catch {
    return '';
  }
}

/** Returns the node-postgres `ssl` option for a connection string. */
export function postgresSslOption(connectionString) {
  if (isLoopbackPostgresUrl(connectionString)) return false;
  const hostname = hostnameOf(connectionString);
  if (hostname.endsWith('.supabase.co') || hostname.endsWith('.supabase.com')) {
    return { ca: SUPABASE_CA };
  }
  return true;
}
