This is the announcement widget designer and the Design/Code switch used on the previous app. Saving it here to build ideas off of. 

# Widget Designer & Customizer Dialog

The widget customizer is a **modal dialog** that opens when users click the "Customize" button. It's the central UI for designing announcement widgets.

### Layout
Mobile-first design. No "outside container" - the descriptions below describe the whole content, which fills the screen. 

- **Desktop**: Full-screen modal, max width 1200px, stacked vertical layout. 
  - **Navigation Pane** (controls): View selector (Desktop, Tablet, and Mobile) and Design/Code editor switch, Save and Discard. All icons are square. Filler icons at the start. No X button - the user must cancel or save. 
  - **Top pane** (preview): Live preview of the widget. Live content, no server calls during editing. 
  - **Bottom pane** (editor):
    - Designer: Scrollable editor with tabs and customizer options. 
    - Code Editor: Monaco editor. Changes update live in the widget. 
  
- **Mobile**: Same as desktop, full screen with no padding or margin. Compact to maximize editor and preview space.
  - **Navigation Pane** (controls): 
    - View selector: (Desktop, Tablet, and Mobile) dropdown menu. Icon is currently selected item.
    - Design/Code editor: Dropdown menu. Menu icon is currently selected item icon.
    - Save and Discard: Kebab menu. 
  - **Top pane** (preview): Live preview of the widget. Live content, no server calls during editing. 
  - **Bottom pane** (editor): Editors update live and update each other. 
    - Designer: Scrollable editor with tabs and customizer options. Tabs are extremely compact and scroll sideways on overflow.
    - Code Editor: Monaco editor. Maximizes space usage, minimal padding. 