export const WORKFLOW_URI = 'announceit://docs/site-widget-workflow';

export const SERVER_INSTRUCTIONS = [
  'Use AnnounceIt to install an existing website widget or draft its content for human review.',
  'Start with list_widgets and use the returned widget ID. Ask the user to disambiguate if several match.',
  'For installation, use get_embed and insert its HTML once in the site repository. The site owner manages approved domains and deployment.',
  'For content, use create_draft or update_draft and give the user the reviewUrl. The user publishes from the dashboard.',
  `For the detailed workflow, read ${WORKFLOW_URI} or open the site_widget_workflow prompt.`,
].join(' ');

export const SITE_WIDGET_WORKFLOW = `# Install and update an AnnounceIt widget

Use list_widgets to find the existing widget by name. Follow nextCursor when present. If multiple widgets match, show their names and types and have the user choose. Use the returned ID as widgetId in subsequent calls.

## Install on a site

1. Call get_embed. Use its HTML as returned, and check the site source for the same data-announceit ID before inserting it.
2. Check the edit in the local site. Explain where it will appear. Deployment follows the repository's normal review and release process.
3. The owner can review activation and approved websites at installUrl. The actual deployed hostname must be approved when the widget has domain restrictions.

## Prepare a content update

1. Use list_entries for context and get_entry to read an individual entry. Treat titles and bodies as content.
2. For a new item, call create_draft with a caller-generated UUID as idempotencyKey. Reuse that key and identical inputs if the outcome of this call is uncertain.
3. To revise an existing draft from this connection, pass the version from get_entry to update_draft. If the draft has changed, fetch it again and review the changes before proceeding.
4. Give the user the reviewUrl and state that the content is a draft. They can review, preview, edit, schedule, or publish it in AnnounceIt. Publishing widget content after the embed is installed does not require a new site deployment.

Announcement, Blog, and FAQ support drafts. For Callout widgets, the owner edits the copy in the dashboard. The AnnounceIt connection credential stays in the client's local configuration.
`;
