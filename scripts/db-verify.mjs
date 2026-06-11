// Verifies the applied schema. Run: node --env-file=.env scripts/db-verify.mjs
import pg from 'pg';
const { Client } = pg;

const client = new Client({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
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

const present = new Set(tables.map((t) => t.tablename));
const missing = expected.filter((t) => !present.has(t));
console.log(missing.length ? `MISSING: ${missing.join(', ')}` : 'all expected tables present');

// audit_logs must be immutable: no UPDATE/DELETE policies.
const auditPolicies = (
  await client.query(`select cmd from pg_policies where tablename = 'audit_logs';`)
).rows.map((r) => r.cmd);
console.log(`audit_logs policies: ${auditPolicies.join(', ') || '(none)'}`);
const mutable = auditPolicies.some((c) => c === 'UPDATE' || c === 'DELETE');
console.log(`audit_logs immutable (no UPDATE/DELETE policy): ${!mutable}`);

await client.end();
