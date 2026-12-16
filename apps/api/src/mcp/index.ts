import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import type { Env } from '../env.js';
import { verifyPilotCredential, type AgentCredential } from './pilotCredential.js';
import { registerAgentTools } from './tools.js';
import { SERVER_INSTRUCTIONS, SITE_WIDGET_WORKFLOW, WORKFLOW_URI } from './workflow.js';

export async function handleMcp(request: Request, env: Env): Promise<Response> {
  const {
    AGENT_MCP_SIGNING_KEY: secret,
    WIDGET_RUNTIME_URL: runtimeOrigin,
    AGENT_MCP_RATE_LIMIT: limit,
  } = env;
  if (
    env.AGENT_MCP_ENABLED !== 'true' ||
    !secret ||
    secret.length < 32 ||
    !runtimeOrigin ||
    !limit
  ) {
    return new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  }

  const origin = request.headers.get('Origin');
  if (origin && origin !== new URL(request.url).origin) return new Response(null, { status: 403 });
  const credential = await verifyPilotCredential(request.headers.get('Authorization'), secret);
  if (!credential) {
    return new Response(null, { status: 401, headers: { 'WWW-Authenticate': 'Bearer' } });
  }
  return serveMcp(request, env, credential);
}

export async function serveMcp(request: Request, env: Env, credential: AgentCredential) {
  const { WIDGET_RUNTIME_URL: runtimeOrigin, AGENT_MCP_RATE_LIMIT: limit } = env;
  if (!runtimeOrigin || !limit) return new Response(null, { status: 503 });
  const origin = request.headers.get('Origin');
  if (origin && origin !== new URL(request.url).origin) {
    return new Response(null, { status: 403 });
  }
  if (request.method !== 'POST') {
    return new Response(null, { status: 405, headers: { Allow: 'POST' } });
  }
  if (!(await limit.limit({ key: `http:${credential.id}` })).success) {
    return new Response(null, { status: 429, headers: { 'Retry-After': '60' } });
  }

  const server = new McpServer(
    { name: 'announceit', version: '0.1.0' },
    { instructions: SERVER_INSTRUCTIONS, maxToolInputElements: 24 },
  );
  registerAgentTools(server, env, credential, runtimeOrigin, limit);
  server.registerResource(
    'site_widget_workflow',
    WORKFLOW_URI,
    {
      title: 'Install and update an AnnounceIt widget',
      description:
        'Agent instructions for finding a widget, installing it, and sending a draft for review.',
      mimeType: 'text/markdown',
    },
    (uri) => ({
      contents: [{ uri: uri.href, mimeType: 'text/markdown', text: SITE_WIDGET_WORKFLOW }],
    }),
  );
  server.registerPrompt(
    'site_widget_workflow',
    {
      title: 'Install and update an AnnounceIt widget',
      description:
        'Find an existing widget, install its embed, and prepare a draft for human review.',
    },
    () => ({ messages: [{ role: 'user', content: { type: 'text', text: SITE_WIDGET_WORKFLOW } }] }),
  );

  const transport = new WebStandardStreamableHTTPServerTransport({
    enableJsonResponse: true,
    maxRequestBodySize: 16 * 1024,
  });
  await server.connect(transport);
  try {
    const response = await transport.handleRequest(request);
    const headers = new Headers(response.headers);
    headers.set('Cache-Control', 'no-store');
    return new Response(response.body, { status: response.status, headers });
  } finally {
    await server.close();
  }
}
