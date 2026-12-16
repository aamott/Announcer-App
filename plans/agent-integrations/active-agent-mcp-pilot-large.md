# Story: Pilot remote MCP and widget drafts

Epic: `plan:agent-integrations`

## Tool contract

| Tool | Inputs and result |
| --- | --- |
| `list_widgets` | Optional name query and cursor. Return scoped widget IDs, names, types, lifecycle, and available actions. Give the caller enough detail to resolve duplicate names. |
| `get_embed` | Widget ID. Return the same HTML the dashboard copies, the dashboard Install link, and a lifecycle hint. Generating or reading the snippet does not load the embed. |
| `list_entries` | Feed-widget ID and cursor. Return currently public entries and drafts from the current connection, with titles, excerpts, state, and versions. |
| `get_entry` | Widget and entry IDs. Return the visible entry's full content and version. |
| `create_draft` | Feed-widget ID, title, body, and caller-supplied idempotency key. Return the saved ID, version, and dashboard review link. |
| `update_draft` | Widget and entry IDs, expected version, and changed content fields. Apply only to a draft created by this connection. Return its new version and review link. |

A transport retry of a create returns the existing entry ID for the same request. Changing the payload with the same key returns a conflict. A stale update returns a conflict and prompts the caller to fetch and review the current draft; it never overwrites a human edit. Tool results carry stable error codes for bad input, unavailable resources, unsupported capabilities, conflicts, and retryable limits.

## Implementation

- Use a Worker-compatible MCP implementation verified against both clients. Keep transport and tool schemas separate from authorization and storage. Use stateless request handling and bound request input, list page size, and returned content. Require credentials before data access. Keep protocol discovery free of database calls.
- Issue named, expiring pilot credentials only in hosted dev. Store token digests and widget grants in service-only storage. Grant owners scoped read or read-and-draft access to selected widgets they own. Recheck live ownership, widget state, and revocation on data calls. Invalidate grants in the ownership transfer transaction so they stay invalid if the widget is transferred back. Suppress archived or deleted widgets. Keep production closed until its own release gate.
- Use a small database boundary for data tools. Combine credential and scope checks with the operation, with one database round trip per data call as the budget. Check and write atomically. Enforce `published = false` and an unset schedule on create. Use a database-controlled entry version that advances for dashboard and agent edits. Check that version and draft state atomically on update. Record connection attribution and bounded retry receipts transactionally. Agree and document how long a create key can be retried before adding retention cleanup.
- Use the existing feed rows, validation constraints, renderer, and content UI. Keep browser and agent permissions distinct. Use the existing Content edit deep link for exact draft review. Show the connection name on the draft and verify it remains meaningful after revocation. Share the snippet generator between the dashboard and Worker, with runtime and dashboard links coming from deployment configuration.
- Return small pages and actionable validation errors. Put conservative per-connection limits on pilot traffic and tune public defaults from measured request counts. Measure calls for the expected workflow and log only the tool name, status, latency, and a safe request identifier.

## Agent guidance

- Give the client a short workflow during MCP initialization. Describe when to call each tool, where its IDs come from, how to handle conflicts and retries, and what link to return to the user.
- Serve one maintained workflow as an MCP Markdown resource and reusable prompt. Keep the setup page for people connecting a client and link it to the agent workflow rather than copying the tool reference.

## Verification and acceptance

- Unit and database tests cover tool schemas, field limits, widget types, scope outside the grant, cross-account enumeration, read-only credentials, expiry, revocation, ownership transfer, deleted/archived widgets, attribution, and browser access boundaries. Prove concurrent creates with the same key deduplicate and concurrent dashboard publish or edit cannot be overwritten.
- Apply dev migrations, run `npm run verify`, schema and integration checks, and the targeted browser review test. Exercise both clients against the deployed dev Worker with two accounts. Run the GitHub Pages walkthrough with an approved disposable Pages site and widget, check allowed-domain behavior, and verify a unique draft marker appears only after dashboard publication.
- Record client versions, route/build versions, and measured requests, database round trips, latency, and response sizes. Confirm management calls create no widget view usage. Remove fixtures and pilot credentials. Update the evergreen auth, database, and testing specs.

## Pilot evidence

- Local SQL and hosted-dev SDK runs exercised data scope, draft retries, concurrent edits, revoked connections, and public serving after human publication.
- Codex CLI 0.177.3 discovered the tools from MCP, installed the snippet in a disposable static site repository, and drafted a release update. Chromium followed its exact review link in the dashboard preview, checked attribution and preview, and published the update. The same installed page showed the new post. Claude Code 2.1.301 connected to the live MCP server. An authenticated Claude Code agent run and a public GitHub Pages rehearsal remain part of the launch walkthrough.
- The native Codex workflow used three data tools and three database round trips. One hosted measurement returned 808 bytes for initialization (190 ms) and 400 bytes for a one-widget lookup (178 ms) from the test machine.
- Fixed the browser harness to forward its explicit test env file through the workspace command so Workers use the selected project even in a fresh worktree.
