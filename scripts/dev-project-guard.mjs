// Shared guard for scripts that mutate a Supabase project. The production ref
// is embedded in deployed apps; an env override must never approve it.
export const PRODUCTION_SUPABASE_REF = 'crwwooqrhfpolyzrblfz';

export function normalizeSupabaseUrl(url) {
  return url?.replace(/\/$/, '');
}

/**
 * Returns the normalized dev Supabase URL, or throws before any network/DB
 * mutation when the target is production or an unapproved hosted project.
 */
export function requireDevSupabaseUrl(url, approvedHostedRef) {
  const normalized = normalizeSupabaseUrl(url);
  if (!normalized) throw new Error('SUPABASE_URL is required.');

  const ref = hostedSupabaseRef(normalized);
  if (ref === PRODUCTION_SUPABASE_REF) {
    throw new Error(
      `Refusing to run against the production Supabase project (${PRODUCTION_SUPABASE_REF}).`,
    );
  }

  if (!isLocalSupabaseUrl(normalized) && (!ref || ref !== approvedHostedRef)) {
    throw new Error(
      'Use a local Supabase URL or set the dev-project ref to an independently verified hosted dev project ref.',
    );
  }
  return normalized;
}

function hostedSupabaseRef(url) {
  return /^https:\/\/([a-z0-9]{20})\.supabase\.co$/.exec(url)?.[1];
}

function isLocalSupabaseUrl(url) {
  return /^http:\/\/(?:127\.0\.0\.1|localhost):[0-9]+$/.test(url);
}

function isLoopbackHostname(hostname) {
  return hostname === '127.0.0.1' || hostname === 'localhost' || hostname === '[::1]';
}

/**
 * Verifies that a PostgreSQL connection string targets the same project as a
 * guarded Supabase URL. Supports Supabase direct hosts, the managed pooler's
 * `postgres.<ref>` username convention, and local CLI databases.
 */
export function requireMatchingDevDatabaseUrl(connectionString, supabaseUrl) {
  let database;
  try {
    database = new URL(connectionString ?? '');
  } catch {
    throw new Error('DATABASE_URL must be a valid PostgreSQL connection URL.');
  }

  const normalizedSupabase = normalizeSupabaseUrl(supabaseUrl);
  const supabaseIsLocal = isLocalSupabaseUrl(normalizedSupabase ?? '');
  const databaseIsLocal = isLoopbackHostname(database.hostname);
  if (supabaseIsLocal || databaseIsLocal) {
    if (supabaseIsLocal && databaseIsLocal) return;
    throw new Error('DATABASE_URL and SUPABASE_URL must either both be local or both be hosted.');
  }

  const ref = hostedSupabaseRef(normalizedSupabase ?? '');
  if (!ref) throw new Error('SUPABASE_URL must be a guarded local or hosted Supabase URL.');
  if (ref === PRODUCTION_SUPABASE_REF) {
    throw new Error(
      `Refusing to run against the production Supabase project (${PRODUCTION_SUPABASE_REF}).`,
    );
  }
  if (database.hostname === `db.${ref}.supabase.co`) return;

  const poolerUser = decodeURIComponent(database.username);
  if (database.hostname.endsWith('.pooler.supabase.com') && poolerUser === `postgres.${ref}`) {
    return;
  }
  throw new Error(
    'DATABASE_URL must target the same Supabase project as SUPABASE_URL (direct db.<ref> host or postgres.<ref> pooler user).',
  );
}
