import type { Env } from '../../env.js';
import { createPostgrestClient } from '../../postgrest.js';
import type { PilotCredential } from '../pilotCredential.js';

export async function agentRpc<T>(env: Env, name: string, parameters: Record<string, unknown>) {
  const response = await createPostgrestClient(env).request(`rpc/${name}`, name, {
    method: 'POST',
    body: JSON.stringify(parameters),
  });
  return (await response.json()) as T;
}

export function validateGrant(env: Env, credential: PilotCredential, grantId: string) {
  return agentRpc<boolean>(env, 'validate_agent_oauth_grant', {
    p_id: credential.id,
    p_hash: credential.hash,
    p_grant: grantId,
  });
}

export function revokeConnection(env: Env, ownerId: string, id: string) {
  return agentRpc<string | null>(env, 'revoke_agent_oauth_connection', {
    p_owner: ownerId,
    p_id: id,
  });
}
