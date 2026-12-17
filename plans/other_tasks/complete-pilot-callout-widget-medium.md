# Task: Pilot a Callout widget in hosted development

- **Difficulty:** medium
- **Priority:** Start while `plan:production-billing-rollout` is blocked

## Goal

Exercise the full second-widget path with a configurable callout. A heading, plain-text body, and optional labeled link fit the existing widget settings model and avoid an additional content collection or per-view query. This gives the type picker and shared embed infrastructure a second consumer before Blog introduces separate content and navigation.

## Scope

- Edit copy from the widget page's content area. Owners, widget editors, and content editors can publish it. View-only collaborators can preview it.
- Add Callout to widget creation and the Widgets page using the existing type picker and shell. Validate bounded text and safe link protocols at the write boundary. Use the same rendering path for editor preview and public embed, and the existing published payload, cache, domain verification, and view accounting paths.
- Enable the pilot in hosted development. Exercise it alongside announcement widgets and fix only abstractions that the two types need in common. Update the widget specs once the pilot behavior is verified.

## Acceptance

- In hosted development, create, preview, publish, and embed both types under the same owner. Confirm dashboard lists, Owned and Shared filters, and accepted invitations show the correct type and role.
- Confirm permitted edits refresh the public payload, view-only users cannot edit, and an embed on an unapproved domain shows the warning without recording a billable view.
- Confirm both types use the same account quota and cache behavior. A Callout view makes no extra database or provider requests compared with an announcement view. Run existing announcement regression checks and `npm run verify`.

## Verification

Callout shipped to hosted development in PR #108. Local Chromium verified creation, unsaved preview, saved content after reload, and the real embed alongside Announcement creation. A signed hosted dev test exercised mixed widget quotas, editor and viewer access, domain denial, and the updated payload after a second publish. Offline runtime tests verified that Callouts skip announcement and schedule reads.
