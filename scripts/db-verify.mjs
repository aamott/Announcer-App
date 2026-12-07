// Verifies the applied schema. Run: node --env-file=.env scripts/db-verify.mjs
import pg from 'pg';
const { Client } = pg;

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error('DATABASE_URL missing');
  process.exit(1);
}

const isLoopback = /^(postgres(?:ql)?:\/\/[^@]*@)(127\.0\.0\.1|localhost|\[::1\])(?::\d+)?\//.test(
  connectionString,
);

const client = new Client({
  connectionString,
  ssl: isLoopback ? false : { rejectUnauthorized: false },
});

await client.connect();

const tables = (
  await client.query(`
    select tablename, rowsecurity
    from pg_tables where schemaname = 'public' order by tablename;
  `)
).rows;

const expected = [
  'announcements',
  'audit_logs',
  'notifications',
  'subscriptions',
  'usage_events',
  'users',
  'widget_collaborators',
  'widgets',
];

console.log('Tables (rls = row level security enabled):');
for (const t of tables) console.log(`  ${t.tablename.padEnd(22)} rls=${t.rowsecurity}`);

const byName = new Map(tables.map((t) => [t.tablename, t]));
const missing = expected.filter((t) => !byName.has(t));
const rlsDisabled = expected.filter((t) => byName.get(t)?.rowsecurity === false);
console.log(missing.length ? `MISSING: ${missing.join(', ')}` : 'all expected tables present');
console.log(
  rlsDisabled.length ? `RLS DISABLED: ${rlsDisabled.join(', ')}` : 'RLS enabled on expected tables',
);

// audit_logs must be immutable: no UPDATE/DELETE policies.
const auditPolicies = (
  await client.query(`select cmd from pg_policies where tablename = 'audit_logs';`)
).rows.map((r) => r.cmd);
console.log(`audit_logs policies: ${auditPolicies.join(', ') || '(none)'}`);
const mutable = auditPolicies.some((c) => c === 'UPDATE' || c === 'DELETE');
console.log(`audit_logs immutable (no UPDATE/DELETE policy): ${!mutable}`);

await client.end();

if (missing.length || rlsDisabled.length || mutable) {
  console.error('db.verify.failed');
  process.exit(1);
}
console.log('db.verify.ok');
