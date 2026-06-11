/**
 * Code editor pane (WP-16): a Monaco editor for the widget's custom CSS and
 * custom HTML. Editing the CSS updates the preview AND the Designer tokens live
 * (the managed `:root` block is parsed back into tokens by the shared draft);
 * editing a Designer token rewrites the managed block here — the two panes stay
 * in lockstep.
 *
 * Monaco is loaded only on the client; unit tests mock `@monaco-editor/react`
 * (see the dialog test) so the suite stays fast and offline.
 */
import { useState } from 'react';
import Editor from '@monaco-editor/react';
import styles from './CodeEditor.module.css';

export interface CodeEditorProps {
  readonly cssText: string;
  readonly htmlText: string;
  readonly onCssChange: (text: string) => void;
  readonly onHtmlChange: (text: string) => void;
}

type CodeLang = 'css' | 'html';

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

export function CodeEditor({ cssText, htmlText, onCssChange, onHtmlChange }: CodeEditorProps) {
  const [lang, setLang] = useState<CodeLang>('css');

  return (
    <div className={styles.code}>
      <div className={styles.langTabs} role="tablist" aria-label="Code language">
        <button
          type="button"
          role="tab"
          aria-selected={lang === 'css'}
          className={lang === 'css' ? `${styles.langTab} ${styles.langTabActive}` : styles.langTab}
          onClick={() => setLang('css')}
        >
          CSS
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={lang === 'html'}
          className={lang === 'html' ? `${styles.langTab} ${styles.langTabActive}` : styles.langTab}
          onClick={() => setLang('html')}
        >
          HTML
        </button>
      </div>

      <div className={styles.editorHost}>
        {lang === 'css' ? (
          <Editor
            language="css"
            theme="vs-dark"
            value={cssText}
            options={MONACO_OPTIONS}
            onChange={(value) => onCssChange(value ?? '')}
          />
        ) : (
          <Editor
            language="html"
            theme="vs-dark"
            value={htmlText}
            options={MONACO_OPTIONS}
            onChange={(value) => onHtmlChange(value ?? '')}
          />
        )}
      </div>
    </div>
  );
}
