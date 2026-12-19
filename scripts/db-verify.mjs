// Verifies the applied schema. Run: node --env-file=.env scripts/db-verify.mjs
import pg from 'pg';
import { postgresSslOption } from './postgres-ssl.mjs';
const { Client } = pg;

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error('DATABASE_URL missing');
  process.exit(1);
}

const client = new Client({
  connectionString,
  ssl: postgresSslOption(connectionString),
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
  'widget_invitations',
  'widget_ownership_transfers',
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

// Table-level mutation privilege matrix for the browser-facing roles.
// The browser write surface invariant (plans/features/database.md) allows
// announcement DELETE for signed-in users only. Announcement INSERT and UPDATE
// have column-scoped grants. Everything else —
// including all anon mutation grants and every TRUNCATE/TRIGGER — is
// service-role-only.
// Column-level grants (users.display_name update, widget creation/update
// columns) live in information_schema.column_privileges and never surface as
// table-level privileges here, so users/widgets correctly show no table-level
// mutation grants at all.
const mutationPrivileges = ['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'TRIGGER'];
const privilegeMatrix = {
  authenticated: { announcements: ['DELETE'] },
  anon: {},
};

const grants = (
  await client.query(
    `
    select table_name, grantee, privilege_type
    from information_schema.role_table_grants
    where table_schema = 'public'
      and table_name = any($1)
      and grantee in ('anon', 'authenticated')
      and privilege_type = any($2)
    order by table_name, grantee, privilege_type;
  `,
    [expected, mutationPrivileges],
  )
).rows;

console.log('Mutation privilege matrix (table-level, browser roles):');
const violations = [];
for (const role of Object.keys(privilegeMatrix)) {
  for (const table of expected) {
    const held = grants
      .filter((g) => g.grantee === role && g.table_name === table)
      .map((g) => g.privilege_type);
    const allowed = privilegeMatrix[role][table] ?? [];
    const unexpected = held.filter((p) => !allowed.includes(p));
    console.log(`  ${role.padEnd(14)} ${table.padEnd(22)} ${held.join(',') || '(none)'}`);
    const missingGrant = allowed.filter((p) => !held.includes(p));
    for (const p of unexpected) violations.push(`unexpected ${role}.${table}.${p}`);
    for (const p of missingGrant) violations.push(`missing intended ${role}.${table}.${p}`);
  }
}
console.log(
  violations.length
    ? `UNEXPECTED GRANTS: ${violations.join(', ')}`
    : 'privilege matrix matches browser write surface invariant',
);

const anonReads = (
  await client.query(
    `select tablename from pg_tables
     where schemaname = 'public' and tablename = any($1)
       and has_any_column_privilege('anon', format('%I.%I', schemaname, tablename), 'SELECT')`,
    [expected.filter((table) => table !== 'announcements' && table !== 'widgets')],
  )
).rows;
for (const { tablename } of anonReads) violations.push(`unexpected anon.${tablename}.SELECT`);
console.log(
  anonReads.length
    ? `UNEXPECTED ANONYMOUS READ GRANTS: ${anonReads.map(({ tablename }) => tablename).join(', ')}`
    : 'anonymous sessions cannot read private application tables',
);

// Authenticated announcement UPDATE is column-scoped. Identity, ownership,
// and creation metadata must not be writable through the browser Data API.
const announcementColumnPrivileges = (
  await client.query(`
    select column_name,
      has_column_privilege(
        'authenticated',
        'public.announcements',
        column_name,
        'UPDATE'
      ) as granted,
      has_column_privilege('authenticated', 'public.announcements', column_name, 'INSERT') as insert_granted
    from information_schema.columns
    where table_schema = 'public' and table_name = 'announcements'
    order by column_name;
  `)
).rows;
const announcementTableUpdateGrant = (
  await client.query(
    `select has_table_privilege('authenticated', 'public.announcements', 'UPDATE, INSERT') as granted;`,
  )
).rows[0]?.granted;
const expectedAnnouncementUpdateColumns = [
  'title',
  'content',
  'published',
  'starts_at',
  'ends_at',
  'sort_order',
  'updated_at',
];
const announcementUpdateColumnProblems = [];
if (announcementTableUpdateGrant) {
  announcementUpdateColumnProblems.push(
    'effective table-level UPDATE or INSERT privilege exposes every announcement column',
  );
}
const expectedAnnouncementUpdateColumnSet = new Set(expectedAnnouncementUpdateColumns);
const expectedInsertColumns = new Set([
  ...expectedAnnouncementUpdateColumns,
  'id',
  'widget_id',
  'created_at',
]);
for (const { column_name: column, insert_granted: granted } of announcementColumnPrivileges) {
  if (granted !== expectedInsertColumns.has(column)) {
    announcementUpdateColumnProblems.push(
      `unexpected effective authenticated announcement INSERT grant on ${column}`,
    );
  }
}
const effectiveAnnouncementUpdateColumns = announcementColumnPrivileges
  .filter((column) => column.granted)
  .map((column) => column.column_name);
for (const column of effectiveAnnouncementUpdateColumns) {
  if (!expectedAnnouncementUpdateColumnSet.has(column)) {
    announcementUpdateColumnProblems.push(
      `forbidden effective authenticated announcement UPDATE on ${column}`,
    );
  }
}
for (const column of expectedAnnouncementUpdateColumns) {
  if (!effectiveAnnouncementUpdateColumns.includes(column)) {
    announcementUpdateColumnProblems.push(
      `missing effective authenticated announcement UPDATE on ${column}`,
    );
  }
}
console.log(
  announcementUpdateColumnProblems.length
    ? `ANNOUNCEMENT UPDATE COLUMN GRANTS MISMATCH: ${announcementUpdateColumnProblems.join(', ')}`
    : 'authenticated announcement UPDATE is limited to mutable content columns',
);

// Invitation lifecycle foundations (migration 20261209210000): invite emails
// must be loggable for accountless recipients, and token-only transitions have
// no authenticated actor.
const nullability = (
  await client.query(`
    select table_name, column_name, is_nullable
    from information_schema.columns
    where table_schema = 'public'
      and (
        (table_name = 'notifications' and column_name in ('user_id', 'recipient_email'))
        or (table_name = 'audit_logs' and column_name = 'actor_user_id')
      )
    order by table_name, column_name;
  `)
).rows;
console.log('Invitation lifecycle column posture:');
const columnProblems = [];
const expectNullable = [
  ['notifications', 'user_id'],
  ['notifications', 'recipient_email'],
  ['audit_logs', 'actor_user_id'],
];
for (const [table, column] of expectNullable) {
  const row = nullability.find((r) => r.table_name === table && r.column_name === column);
  const state = row ? `nullable=${row.is_nullable}` : 'MISSING COLUMN';
  console.log(`  ${table}.${column.padEnd(18)} ${state}`);
  if (!row || row.is_nullable !== 'YES') columnProblems.push(`${table}.${column}`);
}
console.log(
  columnProblems.length
    ? `COLUMN POSTURE MISMATCH: ${columnProblems.join(', ')}`
    : 'notifications/audit_logs nullable-recipient posture matches invitation lifecycle needs',
);

const auditActions = (
  await client.query(`
    select enumlabel from pg_enum
    where enumtypid = 'public.audit_action'::regtype order by enumlabel;
  `)
).rows.map((r) => r.enumlabel);
const requiredActions = [
  'collaborator.invited',
  'collaborator.invite_resent',
  'collaborator.invite_revoked',
  'collaborator.invite_declined',
];
const missingActions = requiredActions.filter((a) => !auditActions.includes(a));
console.log(
  missingActions.length
    ? `MISSING audit_action values: ${missingActions.join(', ')}`
    : 'audit_action enum covers the invitation lifecycle actions',
);

const runtimeRpcs = [
  'public.set_widget_lifecycle(uuid,uuid,text,text,timestamptz)',
  'public.get_payg_usage(uuid,timestamptz,text)',
  'public.claim_payg_invoice(text,timestamptz,text)',
  'public.finish_payg_invoice(uuid,uuid)',
  'public.list_payg_budget_notices()',
  'public.finish_payg_budget_notice(uuid,integer)',
  'public.prune_raw_widget_usage()',
  'public.list_widget_public_announcements(uuid,integer,timestamptz)',
  'public.next_widget_content_transition(uuid,timestamptz)',
  'public.issue_agent_pilot_connection(uuid,uuid,text,text,boolean,uuid[])',
  'public.revoke_agent_pilot_connection(uuid)',
  'public.run_agent_mcp_tool(uuid,text,text,jsonb)',
  'public.issue_agent_oauth_connection(uuid,uuid,text,text,boolean,uuid[])',
  'public.validate_agent_oauth_grant(uuid,text,text)',
  'public.list_agent_oauth_connections(uuid)',
  'public.revoke_agent_oauth_connection(uuid,uuid)',
];
const { rows: rpcGrants } = await client.query(
  `select name,
     coalesce(has_function_privilege('service_role', to_regprocedure(name), 'EXECUTE'), false) as service,
     coalesce(has_function_privilege('anon', to_regprocedure(name), 'EXECUTE'), false) as anon,
     coalesce(has_function_privilege('authenticated', to_regprocedure(name), 'EXECUTE'), false) as authenticated
   from unnest($1::text[]) as name`,
  [runtimeRpcs],
);
const invalidRpcs = rpcGrants.filter(
  ({ service, anon, authenticated }) => !service || anon || authenticated,
);
console.log(
  invalidRpcs.length
    ? `RPC PRIVILEGE MISMATCH: ${invalidRpcs.map(({ name }) => name).join(', ')}`
    : 'protected RPCs are executable only by the service role',
);

await client.end();

if (
  missing.length ||
  rlsDisabled.length ||
  mutable ||
  violations.length ||
  announcementUpdateColumnProblems.length ||
  columnProblems.length ||
  missingActions.length ||
  invalidRpcs.length
) {
  console.error('db.verify.failed');
  process.exit(1);
}
console.log('db.verify.ok');
