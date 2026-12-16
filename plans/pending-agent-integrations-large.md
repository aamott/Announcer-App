# Epic: AnnounceIt for Claude Code and Codex

A site owner can use their own Claude Code or Codex session to install an existing widget in a site repository, draft content from repository context, and hand the draft to a human for review. Customers provide their own agent account. AnnounceIt runs the integration endpoint in its existing API Worker and serves embeds through the existing widget runtime.

## Architecture decision

| Approach | Decision |
| --- | --- |
| Remote MCP over Streamable HTTP | Use a stateless `/mcp` endpoint in the API Worker. Both clients discover the same tools and use their normal MCP configuration. |
| Public REST or a packaged local adapter | Defer until there is a direct scripting or offline installation use case. Keep tool handlers small and reusable so a second interface can call them later. |
| Browser automation | Use a real browser to verify human review and the installed widget. Keep automation traffic on the management API. |

Reuse the public snippet generator, type registry, content limits, permissions, and draft lifecycle. Keep the public embed path unchanged. Pilot Announcement, Blog, and FAQ drafts. Callout can supply an embed snippet and can gain write tools once it has a separate draft lifecycle. Publishing and scheduling remain dashboard actions, as do widget creation, settings, sharing, and billing.

## Delivery

1. `plan:agent-mcp-pilot` — one feature PR to `develop`. Apply additive schema in hosted dev before enabling the Worker route. Exercise both coding clients and a GitHub Pages test site.
2. `plan:agent-connection-rollout` and `plan:agent-integration-docs` — one public rollout PR. Add browser authorization and connection management, validate the exact public guide on hosted dev, then promote through the normal `develop` to `main` path. Enable production access and publish the entry points after the release checks pass.

Use the existing API, dashboard, and database deploy units. Track breaking tool changes through a documented compatibility window. Keep the pilot independent of Stripe activation. When rolling out Blog or FAQ support, confirm those widget types are available in the target environment.

## Done when

- A site owner working in a GitHub Pages repository can connect either client, identify an existing widget by name, add its snippet once, and receive a review link for a draft based on the repository's release notes.
- A human can open the exact draft, preview it, and publish it from the dashboard. The installed widget updates without a site redeploy.
- Expired or revoked access, unrelated widgets, draft conflicts, and request retries behave consistently across clients. Hosted-dev evidence includes measured Worker requests, database calls, response sizes, and unchanged public serving.
- A public quickstart, dashboard help link, and operating runbook ship with the feature. Specs record the behavior when each story lands.

## References

[Architecture](../architecture.md) · [Authentication and roles](features/auth.md) · [Database](features/database.md) · [MCP transport](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports) · [Claude Code MCP](https://code.claude.com/docs/en/mcp) · [Codex MCP](https://learn.chatgpt.com/docs/extend/mcp?surface=cli)
