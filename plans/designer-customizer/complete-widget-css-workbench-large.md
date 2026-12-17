# Story: Inspect widget styles and preview changes offline

- Epic `plan:designer-customizer`
- Specs `plans/features/ui-design-widgets.md` and `plans/features/embed-ux.md`

## Problem

The Code editor opens with saved token overrides and custom CSS. A stock widget has an empty token block even though the preview uses a full stylesheet. The compiled CSS and selector reference are behind a disclosure. Agents can retrieve the public embed through MCP, but the embed loads the live runtime and current MCP tools do not return design inputs.

## Code editor

- Open Code mode on **Current styles**. Show the selected theme's resolved values, built-in layout rules, and applied custom CSS in cascade order. Label the source of each section and keep it in sync with the preview. Generate the view from the canonical renderer's stylesheet sections.
- Provide **Edit override** beside a rule or token. Bring its current declarations or value into the editable pane with the original selector and rule context. Keep Theme and Design controls synchronized with token edits. Preserve saved custom CSS as editable source and distinguish it from the sanitized output when they differ.
- Keep shared theme and layout CSS generated. Store only the user's changes in the existing token and custom-CSS fields so theme changes still work, existing widgets round-trip, and saved configs stay small. Opening Code mode alone leaves the design clean.
- Preserve mobile keyboard layout and the ability to preview without custom CSS. Start with rule navigation and insertion. Consider click-to-inspect only after testing whether users can find the rule they need.

## Offline preview and review

| Approach | Tradeoff |
| --- | --- |
| Download rendered HTML and CSS | Smallest export. Subsequent file edits would bypass the live renderer's CSS normalization and checks. |
| Versioned snapshot with a browser build of the shared renderer | One download, editable source, and the same rendering and validation on every iteration. Use this approach. |
| Run the full development stack or call a hosted preview on each edit | Requires service setup or recurring requests for a task the browser can do locally. |

1. Add a Designer download and one scoped read tool for the agent. Export a versioned snapshot with the design inputs, saved-design fingerprint, and bounded sample content by default. Let authorized users opt into eligible public content. Include the matching local renderer, a preview page, editable overrides, and brief instructions. Return compact snapshot data and the versioned preview asset reference through MCP so the client downloads the renderer once. Keep exports in the user's local workspace and out of the deployed site.
2. Render locally with the same mount structure, CSS cascade, sanitizer, markup, and browsing behavior as the public embed. Support a standalone sandboxed preview and a local-only mount in the customer's actual site when the site's styles affect the result. Reuse existing local site tooling. The preview loads no AnnounceIt endpoint, checks no billing state, and records no views. Keep credentials out of snapshots and prevent CSS or content from initiating external requests in the standalone preview.
3. Bring the edited design fields back to the dashboard as an unsaved change. Use the existing widget-edit permission and an explicit human save. If the saved design or renderer revision changed, show the difference and require a fresh preview before applying. Recheck the saved revision at the write to catch edits made during review. Review and apply the same validated inputs. Tell the user when saving will immediately update an active widget.
4. Add the download, local test, and dashboard review workflow to MCP tool guidance and the public agent guide. Explain that matching renderer versions and inputs produce matching widget output. Use the local site mount to account for host CSS, fonts, and viewport. Real content may change with schedules and edits.

## Acceptance

- A stock widget shows meaningful current CSS the first time Code mode opens. A user can find and change the rule for a visible element and see it update before saving. Existing overrides, token resets, and theme switching retain their behavior.
- For Announcement, Blog, FAQ, and Callout, compare the canonical CSS and markup for identical inputs, then check computed styles and interactive browsing in a browser with matching host styles and viewport. Include CSS normalization differences, layout variants, and bounded content.
- Repeated edits and reloads succeed with AnnounceIt network requests blocked. Verify the local preview never calls the public payload or billing path. A local site rehearsal uses the matching mount, then confirms the reviewed change on the live dev widget after one human save.
- Check wrong-widget, revoked, and unrelated grants and stale snapshot imports. Record that the snapshot uses one bounded management read and that public embed bundle size, query count, and view accounting stay steady.

## Verification

- Shared output tests cover Announcement, Blog, FAQ, and Callout. Chromium exercised the download, offline edit, and import at the Designer's normal route.
- A disposable hosted-dev widget retained its previous style until the human save. Its runtime response then returned CSS identical to the offline preview. The snapshot permissions and publication filters passed locally and against hosted dev.
