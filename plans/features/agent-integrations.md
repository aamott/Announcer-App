# Agent integrations

The hosted-development pilot serves remote MCP from the API Worker. Claude Code and Codex run on the customer's side. Management operations make no model calls or billable widget views. The product embed stays in the existing widget runtime.

## Agent guidance

The MCP initialization instructions give the shortest workflow. Tool descriptions and schemas teach discovery, input fields, scope, retries, and the next action. The `site_widget_workflow` prompt and `announceit://docs/site-widget-workflow` Markdown resource share one source. Agents can use the core workflow from tool discovery even if their client does not render prompts or resources.

- Use `list_widgets` to find the scoped widget. Resolve ambiguous names with the user and use the returned stable ID.
- Use `get_embed` to install the public HTML once in the website repository. Its install link points to dashboard setup, where the owner can manage activation and approved websites.
- Use `get_widget_preview` for CSS changes. A read connection can retrieve a scoped, versioned design snapshot in one management RPC. It uses sample content unless the client requests the bounded currently published content. Download the matching viewer once, iterate on localhost, then return the edited JSON and Designer review URL. An authorized human imports and saves the CSS.
- Use `list_entries` and `get_entry` for context. Lists use bounded pages and excerpts. The connection can read eligible public feed entries and its own drafts.
- Use `create_draft` for a new Announcement, Blog, or FAQ entry. Retry the same UUID and content when the outcome is uncertain. A changed payload with the same key conflicts. Use `update_draft` with the current version to revise a draft made by the same connection. A human edit, publication, or scheduling change invalidates stale versions.
- Return the exact dashboard review link. The human reviews and publishes. The review sheet identifies the connection that drafted the entry. Callout uses the same embed tool and has no agent draft operation.

## Browser connections

Account → Agent connections gives the approved MCP endpoint and setup commands for Claude Code and Codex. The client opens an AnnounceIt consent page. The verified owner chooses widgets, grants read or read-and-draft access, or denies the request. Password and Google sign-in reuse the dashboard flows. The current account, client name, and loopback return destination are shown before approval.

OAuth clients get resource-specific access and refresh tokens from the API Worker's OAuth provider. The provider owns client registration, PKCE, and token transport. It never gives the agent a dashboard session. The dashboard API checks the current owner and selection before creating a connection, and tools reuse the database authorization check. An unclaimed approval expires after ten minutes. A connected client expires 30 days after code redemption. Revocation takes effect on the next data call even if the provider still has a cached token. Ownership transfers invalidate the affected widget grant. Operators can roll back the OAuth endpoints independently of the dev pilot.

Use the [deployment guide](../../DEPLOYMENT.md#agent-browser-sign-in) for activation and the Account page's Connection help link for customer setup.

## Pilot controls

Hosted-dev connections are issued by an operator for selected widgets owned by the account. They have read or read-and-draft permissions, expire after one day, and can be revoked. A transfer or soft deletion invalidates the widget grant. The database rechecks the scope on every data tool and keeps create retry receipts for the life of the pilot connection. The pilot bounds each connection to 100 created drafts and the edge limits up to 60 requests and 60 data calls per minute per location.

The Worker rejects invalid credential signatures before accessing Supabase. Each data tool uses a single service-only SQL call. The public tool contract lives in the code, and the operator setup and testing steps are in [the deployment guide](../../DEPLOYMENT.md#agent-mcp-pilot-hosted-development).

Agent entry reads use one database snapshot for connection authorization, widget scope, and content. Draft writes recheck authorization inside the existing write transaction.
