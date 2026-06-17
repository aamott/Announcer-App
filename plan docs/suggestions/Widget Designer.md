This is the widget designer and the Design/Code switch pattern used on the previous app. It is saved here to build ideas from, but the implementation must be generic across widget types.

# Widget Designer & Customizer Dialog

The widget customizer is a full-screen modal dialog that opens when users click `Design`, `Customize`, or an equivalent widget-design action. It is the central UI for designing a widget's appearance and operational basics.

The designer customizes the widget itself, not the content items published through the widget.

Examples:

* Announcement widget: design the announcement feed container and item styling
* Blog widget: design the post list/detail presentation
* Changelog widget: design release-entry presentation
* Status widget: design status/update presentation

Phase 1 may only expose announcement widgets, but this dialog must not be announcement-specific.

## Core Requirements

* Mobile-first design.
* Full-screen experience on both desktop and mobile.
* No outside container on mobile; the dialog content fills the available screen.
* Live preview uses local draft state during editing.
* No server calls during editing.
* Save is the explicit persistence boundary.
* Discard is the explicit cancel boundary.
* Design and Code editors update the same draft state and update each other.
* The UI must handle long widget names without breaking the toolbar, cards, or forms.

## Desktop Layout

Full-screen modal, max width 1200px, stacked vertical layout.

```text
------------------------------------------------------------
Navigation pane
[ filler/action icons ] [ Desktop Tablet Mobile ] [ Design | Code ] [ Discard ] [ Save ]

Top pane
Live preview

Bottom pane
Designer or Code editor
------------------------------------------------------------
```

### Navigation Pane

Contains:

* View selector: Desktop, Tablet, Mobile
* Design/Code editor switch
* Save
* Discard
* Optional filler/action icons at the start if needed for visual balance

All toolbar icons should be square.

No X button is required, but Discard must be easy to discover. If there are unsaved changes, attempting to discard or leave must confirm the destructive action.

The toolbar must not depend on the full widget name fitting in it. If the widget name is shown in the toolbar, it must truncate safely and expose the full name via accessible title text or equivalent tooltip.

### Top Pane: Preview

Live preview of the widget.

* Uses live content already loaded into local state.
* Does not call the server during editing.
* Reflects changes from Designer mode and Code mode immediately.
* Should support Desktop, Tablet, and Mobile preview widths.

### Bottom Pane: Editor

The bottom pane switches between Designer and Code mode.

Designer:

* Scrollable editor with compact tabs and customizer options.
* Tabs should remain usable with narrow widths.
* Editors should update local draft state.

Code Editor:

* Monaco editor.
* Changes update the preview live.
* Code mode and Designer mode update each other through the same draft state.

## Mobile Layout

Same conceptual layout as desktop, full screen with no padding or margin. Compactness matters because preview and editor space are limited.

```text
------------------------------------------------------------
Navigation pane
[ device icon v ] [ mode icon v ] [ ... ]

Top pane
Live preview

Bottom pane
Designer or Code editor
------------------------------------------------------------
```

### Mobile Navigation Pane

Contains:

* View selector dropdown: Desktop, Tablet, Mobile. The icon shows the currently selected item.
* Design/Code editor dropdown: the icon shows the currently selected mode.
* Save and Discard in a kebab menu.

The kebab menu should include:

* Save changes
* Discard changes
* Reset changes, if supported

If Discard is inside the kebab menu, unsaved-change state should still be visible somewhere compact, such as a dot, label, or changed-state indicator.

### Mobile Preview

Live preview of the widget.

* Uses local draft state.
* Does not call the server during editing.
* Should remain visible whenever possible.
* May use a constrained preview height so the editor remains usable.

### Mobile Editor

Designer:

* Scrollable editor with compact tabs and customizer options.
* Tabs are extremely compact and scroll sideways on overflow.
* Inputs must remain touch-friendly.

Code Editor:

* Monaco editor.
* Maximizes space usage with minimal padding.
* Must still preserve readable text size and basic accessibility.

## Designer Tabs

Recommended tabs:

```text
Basics
Theme
Colors
Typography
Layout
CSS
```

### Basics

Contains widget-level basics that are not content items.

Fields/actions:

* Widget name
* Widget type, read-only after creation unless the data model explicitly supports conversion
* Optional internal description if supported
* Embed status or copy embed entry point when appropriate

The Widget Designer must include a way to rename the widget. The preferred location is the `Basics` tab.

### Theme

Preset appearance options.

### Colors

Background, text, border, accent, and link colors as supported.

### Typography

Font family, size, weight, line-height, and related options as supported.

### Layout

Spacing, radius, borders, width, alignment, item density, and responsive layout controls as supported.

### CSS

Custom CSS editor or custom CSS field.

CSS changes should update preview locally and should not persist until Save.

## Long Widget Name Handling

The designer must handle long widget names.

Required behavior:

* Widget name input supports the full backend character limit.
* If there is a maximum length, the input communicates it clearly.
* Whitespace-only names are invalid.
* The toolbar does not break if the name is long.
* Preview labels, breadcrumbs, and headings wrap or truncate safely.
* Save and Discard remain reachable at all times.
* Kebab menu remains reachable at all times.

Do not design or test only with short names like `My Widget`.

Use test names like:

```text
Main Website Announcements for the Downtown Summer Events Program and Emergency Weather Updates
```

## API Usage Rules

The designer should minimize API usage.

* Load the current widget design/config once when opening the designer.
* Keep edits in local draft state.
* Do not call the server on each control change.
* Do not call the server for preview updates during editing.
* Save all changes in one explicit save action where practical.
* Discard should drop local draft state without server calls.
* If custom CSS validation requires server-side checks, defer it until Save unless there is a strong security reason to validate earlier.

## Save and Discard Behavior

Save:

* Persists widget basics and design changes.
* Updates the source of truth.
* Closes the designer or confirms success in place, depending on product decision.

Discard:

* Throws away unsaved local draft changes.
* Requires confirmation if unsaved changes exist.
* Should be possible even without an X button.

Unsaved changes:

* Must be tracked across Designer and Code modes.
* Must survive switching between preview device sizes.
* Must not be lost by switching tabs.

## Accessibility and Mobile Usability

* Controls must be keyboard accessible.
* Switches/dropdowns must have accessible labels.
* Focus states must be visible.
* Touch targets should be large enough on mobile.
* Reduced motion preferences should be respected.
* Monaco/editor text should remain readable on mobile.
* Destructive actions require confirmation.