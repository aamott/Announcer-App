# Epic: Blog and FAQ pilots

- **Target:** hosted development while live billing activation is pending
- **Depends on:** `plan:pilot-callout-widget`

## Decisions

Blog and FAQ reuse the existing feed rows for title, plain-text body, publication state, schedule, and manual order. Both need those fields and the same accepted content permissions. Keeping one table and query also reuses the feed payload guardrails, content revisions, and scheduled cache expiry. Dedicated tables become useful when posts need their own pages, metadata, or archive queries.

Visitors expand full posts and answers with native disclosure controls. A separate list/detail router would duplicate state in every embed and still require a separate URL strategy for indexable posts. Keep this pilot embedded and bounded by the platform feed-payload guardrail: legacy 15-default/25-maximum `maxItems` values migrate into the Designer-owned **include up to** control, while **visible at once** remains a type- and layout-aware Designer control rather than a backend cap. Authors see the length limit before saving and the database enforces it, so new posts and answers fit the public payload without clipping. Use plain text with preserved line breaks and no upload controls, remote fetching, or rich-text parsing.

Use the existing draft recovery, editor, and publication schedule with labels tailored to each widget type. A longer writing area and optional unsaved preview fit inside the existing responsive editor. Widget settings, sharing, setup, and public billing all use the existing routes.

The owner requested widget-type work while business verification is pending. The hosted development pilots may proceed before `plan:phase1-hardening` closes. Review the existing hardening gate before production promotion.

## Acceptance

- [ ] Create and manage Blog and FAQ widgets alongside Announcement and Callout. Widget lists, sharing roles, preview, and settings behave correctly for each type.
- [ ] Save a draft, publish, and edit using the existing content roles. Verify drafts are excluded from the public embeds and oversized entries are rejected before they can be clipped.
- [ ] Verify both types in Chromium with keyboard controls and narrow viewports. Verify escaped content, real embeds, and no extra per-view database requests or provider dependencies.
- [ ] Document the common widget implementation steps after testing both storage patterns. Update the living specs, apply the migration in hosted development, and verify the deployment before closing this work item.
