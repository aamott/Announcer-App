# Scope widget announcement drafts by widget ID

Fixed-widget creation drafts use a display name in the storage key. Widgets with the same name can restore each other's drafts, and renaming a widget changes the key.

- Use the widget ID for new fixed-widget drafts and preserve the separate Content picker scope.
- Define recovery for legacy name-only drafts, whose widget identity is ambiguous.
- Verify isolation between two widgets with the same name and recovery after renaming the same widget.
