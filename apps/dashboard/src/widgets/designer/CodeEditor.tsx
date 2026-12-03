/**
 * Code editor pane (WP-16): a Monaco editor for the widget's custom CSS.
 * Editing the CSS updates the preview AND the Designer tokens live
 * (the managed `:root` block is parsed back into tokens by the shared draft);
 * editing a Designer token rewrites the managed block here — the two panes stay
 * in lockstep.
 *
 * Monaco is loaded only on the client; unit tests mock `@monaco-editor/react`
 * (see the dialog test) so the suite stays fast and offline.
 */
import Editor from '@monaco-editor/react';
import styles from './CodeEditor.module.css';

export interface CodeEditorProps {
  readonly cssText: string;
  readonly onCssChange: (text: string) => void;
}

const MONACO_OPTIONS = {
  minimap: { enabled: false },
  fontSize: 13,
  lineNumbers: 'on',
  scrollBeyondLastLine: false,
  // Minimal padding to maximise editor space (per spec).
  padding: { top: 8, bottom: 8 },
  automaticLayout: true,
  tabSize: 2,
  wordWrap: 'on',
} as const;

export function CodeEditor({ cssText, onCssChange }: CodeEditorProps) {
  return (
    <div className={styles.code}>
      <div className={styles.editorHost}>
        <Editor
          language="css"
          theme="vs-dark"
          value={cssText}
          options={MONACO_OPTIONS}
          onChange={(value) => onCssChange(value ?? '')}
        />
      </div>
    </div>
  );
}
