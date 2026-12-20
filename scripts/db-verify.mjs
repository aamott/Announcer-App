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

// Audit policies never allow writes through RLS.
const auditPolicies = (
  await client.query(`
    select cmd from pg_policies where schemaname = 'public' and tablename = 'audit_logs'
  `)
).rows.map((row) => row.cmd);
const mutable = auditPolicies.some((command) => command !== 'SELECT');
console.log(`audit_logs policies: ${auditPolicies.join(', ') || '(none)'}`);
console.log(`audit_logs immutable (read-only policies): ${!mutable}`);

// Use privileges effective via direct grants, inherited roles and PUBLIC.
// Expected column writes come from the public Data API contract and migrations.
const announcementUpdate = [
  'title',
  'content',
  'published',
  'starts_at',
  'ends_at',
  'sort_order',
  'updated_at',
];
const allowedColumns = {
  announcements: {
    INSERT: [...announcementUpdate, 'id', 'widget_id', 'created_at'],
    UPDATE: announcementUpdate,
  },
  users: { INSERT: ['id', 'email', 'display_name', 'email_verified'], UPDATE: ['display_name'] },
  widgets: {
    INSERT: ['owner_id', 'type', 'name', 'config'],
    UPDATE: ['name', 'config', 'updated_at'],
  },
};
const browserRoles = ['anon', 'authenticated'];
const mutationPrivileges = ['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'TRIGGER'];
const { rows: tablePrivileges } = await client.query(
  `select role_name, tablename, privilege,
     has_table_privilege(role_name::name, format('%I.%I', schemaname, tablename), privilege) as granted
   from pg_tables cross join unnest($2::text[]) as role_name
   cross join unnest($3::text[]) as privilege
   where schemaname = 'public' and tablename = any($1)
   order by role_name, tablename, privilege`,
  [expected, browserRoles, mutationPrivileges],
);
const { rows: columnPrivileges } = await client.query(
  `select role_name, table_name, column_name, privilege,
     has_column_privilege(role_name::name, format('%I.%I', table_schema, table_name), column_name, privilege) as granted
   from information_schema.columns cross join unnest($2::text[]) as role_name
   cross join unnest(array['INSERT', 'UPDATE']) as privilege
   where table_schema = 'public' and table_name = any($1)
   order by role_name, table_name, column_name, privilege`,
  [expected, browserRoles],
);

const violations = [];
for (const { role_name: role, tablename: table, privilege, granted } of tablePrivileges) {
  const allowed = role === 'authenticated' && table === 'announcements' && privilege === 'DELETE';
  if (allowed !== granted) {
    violations.push(`${granted ? 'unexpected' : 'missing'} ${role} ${privilege} on ${table}`);
  }
}
for (const {
  role_name: role,
  table_name: table,
  column_name: column,
  privilege,
  granted,
} of columnPrivileges) {
  const allowed =
    role === 'authenticated' && Boolean(allowedColumns[table]?.[privilege].includes(column));
  if (allowed !== granted) {
    violations.push(
      `${granted ? 'unexpected' : 'missing'} ${role} ${privilege} on ${table}.${column}`,
    );
  }
}

const anonReads = (
  await client.query(
    `select tablename from pg_tables
     where schemaname = 'public' and tablename = any($1)
       and has_any_column_privilege('anon', format('%I.%I', schemaname, tablename), 'SELECT')`,
    [expected.filter((table) => table !== 'announcements' && table !== 'widgets')],
  )
).rows;
for (const { tablename } of anonReads) violations.push(`unexpected anon SELECT on ${tablename}`);
console.log(
  violations.length
    ? `BROWSER GRANT MISMATCH: ${violations.join(', ')}`
    : 'Effective browser grants match the write and private-read boundaries',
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
  columnProblems.length ||
  missingActions.length ||
  invalidRpcs.length
) {
  console.error('db.verify.failed');
  process.exit(1);
}
console.log('db.verify.ok');
