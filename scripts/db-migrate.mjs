// Retired pre-cutover migration runner, kept only as a guard against using the
// legacy public.schema_migrations history. Supabase CLI owns migration
// execution and history; see DEPLOYMENT.md.
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import pg from 'pg';
import { postgresSslOption } from './postgres-ssl.mjs';

const { Client } = pg;

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error('DATABASE_URL missing');
  process.exit(1);
}

const MIGRATIONS_DIR = path.resolve('supabase/migrations');

// Hosted connections use verified TLS; loopback Postgres (the local Supabase
// CLI database) does not support TLS and is the only exception.
const client = new Client({
  connectionString,
  ssl: postgresSslOption(connectionString),
});

async function main() {
  if (readdirSync(MIGRATIONS_DIR).some((file) => /^\d{14}_.*\.sql$/.test(file))) {
    throw new Error(
      'Legacy migration runner retired. Use the Supabase CLI migration workflow in DEPLOYMENT.md.',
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
