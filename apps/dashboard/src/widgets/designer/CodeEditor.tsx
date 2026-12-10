/**
 * Code editor pane: a Monaco editor for the widget's custom CSS. Editing the
 * CSS updates the preview AND the visual tokens live through the shared draft;
 * editing a visual token rewrites the managed block here. Monaco follows the
 * dashboard's light/dark theme rather than forcing a dark editor in light mode.
 *
 * Monaco is bundled and self-hosted through `monacoSetup`; unit tests mock
 * `@monaco-editor/react` and the setup boundary so the suite stays fast and
 * offline.
 */
import { useEffect, useRef, useState } from 'react';
import Editor, { type OnMount } from '@monaco-editor/react';
import './monacoSetup.js';
import { useMediaQuery } from './useMediaQuery.js';

export interface CodeEditorProps {
  readonly cssText: string;
  readonly onCssChange: (text: string) => void;
  /** Ctrl/Cmd+S muscle memory inside Monaco triggers the same explicit Save. */
  readonly onSave: () => void;
}

const MONACO_OPTIONS = {
  minimap: { enabled: false },
  fontSize: 13,
  lineNumbers: 'on',
  scrollBeyondLastLine: false,
  padding: { top: 8, bottom: 8 },
  automaticLayout: true,
  tabSize: 2,
  wordWrap: 'on',
} as const;

/**
 * Resolves the dashboard's dark state. The token system currently follows
 * `prefers-color-scheme`; the `.dark` hook is also honored for forced-theme
 * embedding/tests. A MutationObserver keeps Monaco in sync if that class flips.
 */
function useDashboardDarkMode(): boolean {
  const systemDark = useMediaQuery('(prefers-color-scheme: dark)');
  const [classDark, setClassDark] = useState(() =>
    typeof document === 'undefined' ? false : document.documentElement.classList.contains('dark'),
  );

  useEffect(() => {
    if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;
    const update = () => setClassDark(document.documentElement.classList.contains('dark'));
    update();
    const observer = new MutationObserver(update);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);

  return systemDark || classDark;
}

export function CodeEditor({ cssText, onCssChange, onSave }: CodeEditorProps) {
  const dark = useDashboardDarkMode();
  const saveRef = useRef(onSave);
  useEffect(() => {
    saveRef.current = onSave;
  }, [onSave]);

  const handleMount: OnMount = (editor, monaco) => {
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => saveRef.current());
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="min-h-0 flex-1">
        <Editor
          language="css"
          theme={dark ? 'vs-dark' : 'vs'}
          value={cssText}
          options={MONACO_OPTIONS}
          onMount={handleMount}
          onChange={(value) => onCssChange(value ?? '')}
        />
      </div>
    </div>
  );
}
