# Scope widget announcement drafts by widget ID

Fixed-widget drafts use the account and widget IDs. The Content picker has its own account-scoped create draft. Legacy name-only drafts lack reliable account and widget identifiers and are ineligible for automatic restore.

The editor tests cover isolation between widgets with the same name and recovery after a rename. See `plans/features/ui-design-widgets.md` for current behavior.
