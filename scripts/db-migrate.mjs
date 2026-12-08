// Tracked SQL migration runner for Supabase Postgres.
// Run: node --env-file=.env scripts/db-migrate.mjs
//
// Applies every supabase/migrations/*.sql in filename order exactly once,
// recording applied files in a schema_migrations table. Each migration runs in
// its own transaction so a failure rolls back cleanly. Safe to re-run.
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import pg from 'pg';

const { Client } = pg;

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error('DATABASE_URL missing');
  process.exit(1);
}

const MIGRATIONS_DIR = path.resolve('supabase/migrations');

// Hosted Supabase requires TLS; the managed cert chain isn't in the local
// trust store. Loopback Postgres (local CLI dev database) does not support
// SSL at all, so it must be disabled there.
const isLoopback = /^(postgres(?:ql)?:\/\/[^@]*@)(127\.0\.0\.1|localhost|\[::1\])(?::\d+)?\//.test(
  connectionString,
);

const client = new Client({
  connectionString,
  ssl: isLoopback ? false : { rejectUnauthorized: false },
});

async function main() {
  if (readdirSync(MIGRATIONS_DIR).some((file) => /^\d{14}_.*\.sql$/.test(file))) {
    throw new Error(
      'Legacy migration runner retired. Use npm run db:migrate after baselining Supabase migration history; see DEPLOYMENT.md.',
    );
  }
  await client.connect();

  await client.query(`
    create table if not exists public.schema_migrations (
      name text primary key,
      applied_at timestamptz not null default now()
    );
    -- Internal meta table: enable RLS with no policies so it is not exposed via
    -- PostgREST (the direct migration connection bypasses RLS as table owner).
    alter table public.schema_migrations enable row level security;
  `);

  const applied = new Set(
    (await client.query('select name from public.schema_migrations')).rows.map((r) => r.name),
  );

  const files = readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  let appliedCount = 0;
  for (const file of files) {
    if (applied.has(file)) {
      console.log(`skip   ${file} (already applied)`);
      continue;
    }
    const sql = readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8');
    try {
      await client.query('begin');
      await client.query(sql);
      await client.query('insert into public.schema_migrations(name) values ($1)', [file]);
      await client.query('commit');
      console.log(`applied ${file}`);
      appliedCount += 1;
    } catch (err) {
      await client.query('rollback');
      console.error(`FAILED ${file}: ${err.message}`);
      throw err;
    }
  }

  console.log(`db.migrate.ok applied=${appliedCount} total=${files.length}`);
}

main()
  .catch((err) => {
    console.error('db.migrate.error', err.message);
    process.exitCode = 1;
  })
  .finally(() => client.end());
