import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it, vi } from 'vitest';
import { verifyPilotCredential } from './pilotCredential.js';

const { runAgentPilot } = await vi.importActual<{
  runAgentPilot(args: string[], env: Record<string, string>): Promise<void>;
}>('../../../../scripts/agent-pilot.mjs');
const host = 'https://shxvcdyxphabegmtlsuh.supabase.co';
const env = {
  SUPABASE_URL: host,
  SUPABASE_SERVICE_ROLE_KEY: 'test-service-key',
  AGENT_MCP_SIGNING_KEY: 'operator-test-key-exceeds-thirty-two-bytes',
};
const id = 'c3f90859-5451-45d2-abe1-7cb891146df7';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('issues to the explicit dev project and keeps the resulting credential private', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'announceit-agent-pilot-'));
  const output = join(directory, 'connection.env');
  const info = vi.spyOn(console, 'log').mockImplementation(() => {});
  const network = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 204 }));
  vi.stubGlobal('fetch', network);
  const args = [
    'issue',
    '--owner',
    id,
    '--widget',
    id,
    '--name',
    'Test client',
    '--output',
    output,
    '--draft',
  ];
  try {
    await runAgentPilot(args, env);
    const token = (await readFile(output, 'utf8')).trim().split('=')[1];
    expect(token).toBeTruthy();
    const connection = await verifyPilotCredential(`Bearer ${token}`, env.AGENT_MCP_SIGNING_KEY);
    expect(connection).not.toBeNull();
    expect(network).toHaveBeenCalledExactlyOnceWith(
      `${host}/rest/v1/rpc/issue_agent_pilot_connection`,
      expect.objectContaining({
        body: JSON.stringify({
          p_id: connection?.id,
          p_owner: id,
          p_widgets: [id],
          p_name: 'Test client',
          p_can_draft: true,
          p_hash: connection?.hash,
        }),
      }),
    );
    expect(info).not.toHaveBeenCalledWith(expect.stringContaining(token ?? 'missing'));
    expect((await stat(output)).mode & 0o777).toBe(0o600);
    await expect(runAgentPilot(args, env)).rejects.toMatchObject({ code: 'EEXIST' });
    await runAgentPilot(['revoke', connection?.id ?? 'invalid'], env);
    expect(network).toHaveBeenLastCalledWith(
      `${host}/rest/v1/rpc/revoke_agent_pilot_connection`,
      expect.any(Object),
    );
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

it('refuses unknown environments and malformed operator arguments', async () => {
  const network = vi.fn();
  vi.stubGlobal('fetch', network);
  await expect(
    runAgentPilot(['revoke', id], { ...env, SUPABASE_URL: 'https://other.example' }),
  ).rejects.toThrow('dev-only');
  await expect(runAgentPilot(['issue', '--owner', 'invalid'], env)).rejects.toThrow('Use issue');
  expect(network).not.toHaveBeenCalled();
});
