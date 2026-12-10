// Seeds a REAL test user (Supabase Auth admin API) + widget + announcements for
// live integration testing. Idempotent. Writes TEST_USER_ID / TEST_WIDGET_ID to .env.
// Run: node --env-file=.env scripts/seed-test-data.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import pg from 'pg';
import { requireDevSupabaseUrl, requireMatchingDevDatabaseUrl } from './dev-project-guard.mjs';
import { postgresSslOption } from './postgres-ssl.mjs';

const { Client } = pg;

const SUPABASE_URL = process.env.SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const DATABASE_URL = process.env.DATABASE_URL;
if (!SUPABASE_URL || !SERVICE_KEY || !DATABASE_URL) {
  console.error('Need SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, DATABASE_URL');
  process.exit(1);
}

// This script creates users and mutates fixtures; it must never target the
// production project or an unapproved hosted project, regardless of .env contents.
let devSupabaseUrl;
try {
  devSupabaseUrl = requireDevSupabaseUrl(SUPABASE_URL, process.env.SUPABASE_DEV_REF);
  // The Auth API uses SUPABASE_URL but the fixture mutations use DATABASE_URL;
  // guarding only one side would still let a mismatched production DB be mutated.
  requireMatchingDevDatabaseUrl(DATABASE_URL, devSupabaseUrl);
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  console.error('For hosted dev, set SUPABASE_DEV_REF to that project ref in .env.');
  process.exit(1);
}

const TEST_EMAIL = 'integration-owner@example.test';
const TEST_WIDGET_ID = '10000000-0000-0000-0000-000000000001';

const adminHeaders = {
  apikey: SERVICE_KEY,
  Authorization: `Bearer ${SERVICE_KEY}`,
  'Content-Type': 'application/json',
};

/** Creates the auth user, or finds the existing one by email. Returns its id. */
async function ensureAuthUser() {
  const res = await fetch(`${devSupabaseUrl}/auth/v1/admin/users`, {
    method: 'POST',
    headers: adminHeaders,
    body: JSON.stringify({ email: TEST_EMAIL, password: 'Test-Passw0rd!', email_confirm: true }),
  });
  if (res.ok) {
    const user = await res.json();
    return user.id;
  }
  // Already exists (or similar) — locate by listing.
  const list = await fetch(`${devSupabaseUrl}/auth/v1/admin/users?per_page=200`, {
    headers: adminHeaders,
  });
  const data = await list.json();
  const match = (data.users ?? []).find((u) => u.email === TEST_EMAIL);
  if (!match) throw new Error(`Could not create or find auth user (${res.status})`);
  return match.id;
}

function setEnvVar(content, key, value) {
  const line = `${key}=${value}`;
  const re = new RegExp(`^${key}=.*$`, 'm');
  return re.test(content) ? content.replace(re, line) : `${content.trimEnd()}\n${line}\n`;
}

const userId = await ensureAuthUser();

const client = new Client({ connectionString: DATABASE_URL, ssl: postgresSslOption(DATABASE_URL) });
await client.connect();
try {
  await client.query(
    `insert into public.users (id, email, display_name, email_verified)
     values ($1, $2, 'Integration Owner', true)
     on conflict (id) do nothing`,
    [userId, TEST_EMAIL],
  );
  await client.query(
    // Upsert, not insert-if-missing: the handle_new_user trigger provisions a
    // free row the moment the auth user is created, so `do nothing` would leave
    // the seeded user on the free tier and the billing PAYG tests would 400.
    `insert into public.subscriptions (user_id, tier, status)
     values ($1, 'standard', 'active')
     on conflict (user_id) do update set tier = 'standard', status = 'active'`,
    [userId],
  );
  await client.query(
    `insert into public.widgets (id, owner_id, type, name)
     values ($1, $2, 'announcement', 'Integration Test Widget')
     on conflict (id) do nothing`,
    [TEST_WIDGET_ID, userId],
  );
  // Reset announcements rather than insert-if-missing: the rows have no unique
  // key to conflict on, so every run would otherwise duplicate them and skew the
  // widget-runtime count assertions. Scoped strictly to the test widget fixture.
  await client.query(`delete from public.announcements where widget_id = $1`, [TEST_WIDGET_ID]);
  await client.query(
    `insert into public.announcements (widget_id, title, content, published, sort_order)
     values
       ($1, 'Welcome', 'This widget is live.', true, 0),
       ($1, 'Second notice', 'Another published announcement.', true, 1),
       ($1, 'Hidden draft', 'Should not be served.', false, 2)
     on conflict do nothing`,
    [TEST_WIDGET_ID],
  );
  const counts = await client.query(
    `select
       (select count(*) from public.announcements where widget_id = $1 and published) as published,
       (select count(*) from public.announcements where widget_id = $1) as total`,
    [TEST_WIDGET_ID],
  );
  console.log(
    `seed.ok user=${userId} widget=${TEST_WIDGET_ID} announcements(published/total)=${counts.rows[0].published}/${counts.rows[0].total}`,
  );
} finally {
  await client.end();
}

let env = readFileSync('.env', 'utf8');
env = setEnvVar(env, 'TEST_USER_ID', userId);
env = setEnvVar(env, 'TEST_WIDGET_ID', TEST_WIDGET_ID);
writeFileSync('.env', env);
console.log('wrote TEST_USER_ID + TEST_WIDGET_ID to .env');
