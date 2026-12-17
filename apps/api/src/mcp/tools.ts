import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { buildWidgetEmbedSnippet, type WidgetConfig } from '@announceit/types';
import {
  createWidgetDesignPreview,
  DESIGN_PREVIEW_DATA_ID,
  DESIGN_PREVIEW_SCRIPT,
  previewMount,
} from '@announceit/widget-renderer/design-preview';
import { z } from 'zod';
import { dashboardUrl, type Env } from '../env.js';
import { createPostgrestClient } from '../postgrest.js';
import type { AgentCredential } from './pilotCredential.js';

const uuid = z.uuid();
const widgetId = uuid.describe('Widget ID returned by list_widgets.');
const entryId = uuid.describe('Entry ID returned by list_entries or create_draft.');
const title = z.string().trim().min(1).max(2048).describe('Plain-text title or FAQ question.');
const body = z
  .string()
  .refine((value) => value.trim().length > 0)
  .describe(
    'Plain-text body or FAQ answer. The JSON-encoded title and body together must fit 8,064 bytes.',
  );
const read = { readOnlyHint: true, destructiveHint: false, openWorldHint: false } as const;
const write = {
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
} as const;
const resultObject = z.record(z.string(), z.unknown());
const itemPage = z.array(resultObject).max(11);

const messages: Readonly<Record<string, string>> = {
  unauthorized: 'Reconnect with an active AnnounceIt credential.',
  unavailable: 'The requested widget or entry is unavailable to this connection.',
  unsupported_widget:
    'This widget supports installation. Edit its content in the AnnounceIt dashboard.',
  read_only: 'This connection has read access. Ask the owner to grant draft access.',
  conflict:
    'The draft or request changed. Fetch the entry and review the current content before continuing.',
  invalid_content:
    'Provide a title and body within the 8,064-byte JSON text budget and a title within 2,048 bytes.',
  rate_limited: 'Wait a minute before retrying the AnnounceIt tool.',
  draft_limit: 'This pilot connection has reached its 100-draft limit.',
  invalid_input: 'Check the tool arguments.',
  design_too_large:
    'This design is too large to export. Shorten the custom styles in the dashboard.',
  temporary_error:
    'AnnounceIt could not complete the request. Reuse the same idempotency key when retrying a draft create.',
};

function result(data: Record<string, unknown>, isError = false): CallToolResult {
  return {
    ...(isError && { isError }),
    content: [{ type: 'text', text: JSON.stringify(data) }],
    structuredContent: data,
  };
}

function toolError(code: string): CallToolResult {
  return result({ code, message: messages[code] ?? messages['temporary_error'] }, true);
}

type Tool =
  'list_widgets' | 'get_embed' | 'list_entries' | 'get_entry' | 'create_draft' | 'update_draft';

const previewInput = z.object({
  widgetId,
  publicContent: z
    .boolean()
    .optional()
    .describe('Include currently published visitor-facing content. Omit for sample content.'),
});

const previewRow = z.object({
  widgetId: uuid,
  widgetType: z.enum(['announcement', 'callout', 'blog', 'faq']),
  config: resultObject,
  entries: z.array(z.object({ title: z.string(), content: z.string() })).max(25),
});

async function formatPreview(payload: Record<string, unknown>, env: Env, publicContent: boolean) {
  if (typeof payload['code'] === 'string') return toolError(payload['code']);
  const row = previewRow.parse(payload);
  // The RPC returns the same config document as the serving path, projected to
  // appearance fields. The shared renderer normalizes legacy field values.
  const config = row.config as unknown as WidgetConfig;
  const snapshot = await createWidgetDesignPreview(
    row.widgetId,
    row.widgetType,
    config,
    publicContent ? { config, entries: row.entries } : undefined,
  );
  const dashboard = dashboardUrl(env);
  return result({
    snapshot,
    viewerUrl: `${dashboard}${DESIGN_PREVIEW_SCRIPT}`,
    dataId: DESIGN_PREVIEW_DATA_ID,
    mountHtml: previewMount(row.widgetId),
    reviewUrl: `${dashboard}/widgets/${row.widgetId}/design`,
  });
}

function page(tool: Tool, payload: Record<string, unknown>): CallToolResult {
  const items = itemPage.parse(payload['items']);
  const last = items[9];
  if (items.length <= 10 || !last) return result({ items, nextCursor: null });
  const nextCursor =
    tool === 'list_widgets' ? { id: last['id'] } : { id: last['id'], createdAt: last['createdAt'] };
  return result({ items: items.slice(0, 10), nextCursor });
}

function formatResult(
  tool: Tool,
  payload: Record<string, unknown>,
  env: Env,
  runtimeOrigin: string,
) {
  const { code } = payload;
  if (typeof code === 'string') return toolError(code);
  if (tool === 'list_widgets' || tool === 'list_entries') return page(tool, payload);
  if (tool === 'get_embed') {
    const id = uuid.parse(payload['widgetId']);
    return result({
      ...payload,
      html: buildWidgetEmbedSnippet(id, runtimeOrigin),
      installUrl: `${dashboardUrl(env)}/widgets/${id}/setup`,
    });
  }
  const id = uuid.parse(payload['id']);
  return result({ ...payload, reviewUrl: `${dashboardUrl(env)}/content?edit=${id}` });
}

export function registerAgentTools(
  server: McpServer,
  env: Env,
  credential: AgentCredential,
  runtimeOrigin: string,
  limit: NonNullable<Env['AGENT_MCP_RATE_LIMIT']>,
): void {
  const db = createPostgrestClient(env);

  async function run(tool: Tool | 'get_widget_preview', input: object): Promise<CallToolResult> {
    const startedAt = Date.now();
    try {
      if (!(await limit.limit({ key: `tool:${credential.id}` })).success)
        return toolError('rate_limited');
      const previewArgs = tool === 'get_widget_preview' ? previewInput.parse(input) : null;
      const response = await db.request(
        previewArgs ? 'rpc/get_agent_widget_design_preview' : 'rpc/run_agent_mcp_tool',
        tool,
        {
          method: 'POST',
          body: JSON.stringify({
            p_connection: credential.id,
            p_hash: credential.hash,
            ...(previewArgs
              ? {
                  p_widget_id: previewArgs.widgetId,
                  p_public_content: previewArgs.publicContent ?? false,
                }
              : { p_operation: tool, p_input: input }),
          }),
        },
      );
      const payload = resultObject.parse(await response.json());
      const output =
        tool === 'get_widget_preview'
          ? await formatPreview(payload, env, previewArgs?.publicContent === true)
          : formatResult(tool, payload, env, runtimeOrigin);
      console.info('agent_mcp_tool', {
        tool,
        outcome: output.isError ? 'denied' : 'ok',
        ms: Date.now() - startedAt,
      });
      return output;
    } catch {
      console.error('agent_mcp_tool', { tool, outcome: 'error', ms: Date.now() - startedAt });
      return toolError('temporary_error');
    }
  }

  server.registerTool(
    'list_widgets',
    {
      description:
        'Find an existing AnnounceIt widget you can use. Start here, use the returned ID, and ask the user to choose if several match.',
      inputSchema: {
        name: z
          .string()
          .trim()
          .max(120)
          .optional()
          .describe('Optional case-insensitive substring of the widget name.'),
        cursor: z
          .object({ id: uuid })
          .optional()
          .describe('The nextCursor from the previous page.'),
      },
      annotations: read,
    },
    (input) => run('list_widgets', input),
  );

  server.registerTool(
    'get_embed',
    {
      description:
        'Get the public HTML to install this existing widget once in the website source. Return the install link for activation or allowed websites.',
      inputSchema: { widgetId },
      annotations: read,
    },
    (input) => run('get_embed', input),
  );

  server.registerTool(
    'get_widget_preview',
    {
      description:
        'Get an authorized widget design snapshot for offline styling. Download viewerUrl once to a private local folder. Serialize snapshot into a script type=application/json with dataId, use mountHtml, and load the local viewer script instead of the public embed script. Edit snapshot.config.customCss or tokens, reload locally, and give the edited snapshot JSON and reviewUrl to the owner. The owner imports it for review and applies it in the dashboard.',
      inputSchema: previewInput.shape,
      annotations: read,
    },
    (input) => run('get_widget_preview', input),
  );

  server.registerTool(
    'list_entries',
    {
      description:
        'Read recent public entries and this connection’s drafts for a feed widget. Use excerpts for context or get_entry for one full entry.',
      inputSchema: {
        widgetId,
        cursor: z
          .object({ id: uuid, createdAt: z.iso.datetime({ offset: true }) })
          .optional()
          .describe('The nextCursor from the previous page.'),
      },
      annotations: read,
    },
    (input) => run('list_entries', input),
  );

  server.registerTool(
    'get_entry',
    {
      description:
        'Read one visible entry and its version. Use its current version before updating a draft.',
      inputSchema: { widgetId, entryId },
      annotations: read,
    },
    (input) => run('get_entry', input),
  );

  server.registerTool(
    'create_draft',
    {
      description:
        'Save a new unpublished Announcement, Blog, or FAQ entry and return its dashboard reviewUrl. The human publishes it.',
      inputSchema: {
        widgetId,
        title,
        body,
        idempotencyKey: uuid.describe(
          'Generate a UUID for this draft. Reuse it with identical inputs on a retry.',
        ),
      },
      annotations: write,
    },
    (input) => run('create_draft', input),
  );

  server.registerTool(
    'update_draft',
    {
      description:
        'Revise a draft created by this connection. Send its current version and the fields to edit. On a conflict, fetch the entry and review changes.',
      inputSchema: z
        .object({
          widgetId,
          entryId,
          expectedVersion: uuid.describe('Current version from get_entry.'),
          title: title.optional(),
          body: body.optional(),
        })
        .refine(
          (input) => input.title !== undefined || input.body !== undefined,
          'Provide title or body.',
        ),
      annotations: write,
    },
    (input) => run('update_draft', input),
  );
}
