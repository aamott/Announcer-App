import { randomUUID } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { mintPilotBearer, pilotBearerHash } from '../apps/api/src/mcp/pilotCredential.ts';

const devOrigin = 'https://shxvcdyxphabegmtlsuh.supabase.co';
const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
async function rpc(env, name, body) {
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key || env.SUPABASE_URL?.replace(/\/$/, '') !== devOrigin) {
    throw new Error(
      'Load the hosted dev Supabase URL and service key. The pilot command is dev-only.',
    );
  }
  const response = await fetch(`${devOrigin}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok)
    throw new Error(`Pilot command failed (${response.status}). Check the owner and widget IDs.`);
}

export async function runAgentPilot(args = process.argv.slice(2), env = process.env) {
  const { positionals, values } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      owner: { type: 'string' },
      widget: { type: 'string', multiple: true },
      name: { type: 'string' },
      draft: { type: 'boolean' },
    },
  });
  const [action, idToRevoke] = positionals;
  if (action === 'revoke' && idToRevoke && uuid.test(idToRevoke) && positionals.length === 2) {
    await rpc(env, 'revoke_agent_pilot_connection', { p_id: idToRevoke });
    console.log(`Revoked pilot connection ${idToRevoke}.`);
    return;
  }

  const { owner, widget, name, draft = false } = values;
  if (
    action !== 'issue' ||
    positionals.length !== 1 ||
    !owner ||
    !uuid.test(owner) ||
    !widget?.length ||
    widget.length > 20 ||
    !widget.every((id) => uuid.test(id)) ||
    !name?.trim() ||
    name.trim().length > 80
  ) {
    throw new Error('Use issue --owner UUID --widget UUID --name NAME [--draft] or revoke UUID.');
  }
  const secret = env.AGENT_MCP_SIGNING_KEY;
  if (!secret || secret.length < 32)
    throw new Error('Load the dev Worker signing key from the operator secret store.');
  const id = randomUUID();
  const token = await mintPilotBearer(id, secret);
  const tokenHash = await pilotBearerHash(token);
  let issued = false;
  const directory = await mkdtemp(join(tmpdir(), 'announceit-agent-pilot-'));
  const output = join(directory, 'connection.env');
  try {
    await rpc(env, 'issue_agent_pilot_connection', {
      p_id: id,
      p_owner: owner,
      p_widgets: widget,
      p_name: name.trim(),
      p_can_draft: draft,
      p_hash: tokenHash,
    });
    issued = true;
    await writeFile(output, `ANNOUNCEIT_MCP_TOKEN=${token}\n`, { mode: 0o600, flag: 'wx' });
  } catch (error) {
    await rm(directory, { recursive: true, force: true });
    if (issued) await rpc(env, 'revoke_agent_pilot_connection', { p_id: id });
    throw error;
  }
  console.log(
    `Issued pilot connection ${id}. It expires in one day. The credential is in ${output}.`,
  );
  return output;
}

if (import.meta.main) {
  try {
    await runAgentPilot();
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'Pilot command failed.');
    process.exitCode = 1;
  }
}
