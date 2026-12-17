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
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import Editor, { type OnMount } from '@monaco-editor/react';
import { MarkerSeverity } from 'monaco-editor';
import type * as Monaco from 'monaco-editor';
import './monacoSetup.js';
import { useMediaQuery } from './useMediaQuery.js';
import { TOKEN_DEFS } from './themes.js';

export interface CodeEditorProps {
  readonly cssText: string;
  readonly onCssChange: (text: string) => void;
  /** Ctrl/Cmd+S muscle memory inside Monaco triggers the same explicit Save. */
  readonly onSave: () => void;
  readonly autoFocus?: boolean;
  readonly location?: { readonly offset: number } | null;
  readonly compact?: boolean;
}

/** Imperative insertion surface used by the selector reference. */
export interface CodeEditorHandle {
  readonly insertText: (text: string) => void;
}

function reveal(editor: Monaco.editor.IStandaloneCodeEditor, position: Monaco.IPosition): void {
  editor.setPosition(position);
  editor.revealPositionInCenterIfOutsideViewport(position);
  editor.focus();
}

function revealOffset(editor: Monaco.editor.IStandaloneCodeEditor, offset: number): void {
  const position = editor.getModel()?.getPositionAt(offset);
  if (position) reveal(editor, position);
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

export const CodeEditor = forwardRef<CodeEditorHandle, CodeEditorProps>(function CodeEditor(
  { cssText, onCssChange, onSave, autoFocus, location, compact },
  ref,
) {
  const dark = useDashboardDarkMode();
  const saveRef = useRef(onSave);
  const editorRef = useRef<Monaco.editor.IStandaloneCodeEditor | null>(null);
  const [issue, setIssue] = useState<Monaco.editor.IMarker>();
  useEffect(() => {
    saveRef.current = onSave;
  }, [onSave]);
  useEffect(() => {
    if (location && editorRef.current) revealOffset(editorRef.current, location.offset);
  }, [location]);

  useImperativeHandle(ref, () => ({
    insertText(text) {
      const editor = editorRef.current;
      if (!editor) return;
      const selection = editor.getSelection();
      if (!selection) return;
      editor.executeEdits('announceit-css-reference', [{ range: selection, text }]);
      editor.pushUndoStop();
      editor.focus();
    },
  }));

  const handleMount: OnMount = (editor, monaco) => {
    editorRef.current = editor;
    if (location) revealOffset(editor, location.offset);
    else if (autoFocus) editor.focus();
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => saveRef.current());
    const completions = monaco.languages.registerCompletionItemProvider('css', {
      triggerCharacters: ['-'],
      provideCompletionItems(model: Monaco.editor.ITextModel, position: Monaco.Position) {
        const beforeCursor = model
          .getLineContent(position.lineNumber)
          .slice(0, Math.max(0, position.column - 1));
        if (!beforeCursor.includes('--')) return { suggestions: [] };
        // Monaco's default CSS word range does not consistently include the
        // leading dashes of a custom property. Compute the replacement range
        // from the actual dashed token so completion never produces `----aw-*`.
        let tokenStart = beforeCursor.length;
        while (tokenStart > 0) {
          const char = beforeCursor.charCodeAt(tokenStart - 1);
          const isWord =
            (char >= 48 && char <= 57) ||
            (char >= 65 && char <= 90) ||
            (char >= 97 && char <= 122) ||
            char === 95 ||
            char === 45;
          if (!isWord) break;
          tokenStart -= 1;
        }
        const partial = beforeCursor.slice(tokenStart);
        const range = {
          startLineNumber: position.lineNumber,
          endLineNumber: position.lineNumber,
          startColumn: position.column - partial.length,
          endColumn: position.column,
        };
        return {
          suggestions: TOKEN_DEFS.map((token) => ({
            label: token.cssVar,
            kind: monaco.languages.CompletionItemKind.Variable,
            insertText: token.cssVar,
            detail: token.label,
            range,
          })),
        };
      },
    });
    editor.onDidDispose(() => completions.dispose());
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
          onValidate={(markers) =>
            setIssue(markers.find((marker) => marker.severity === MarkerSeverity.Error))
          }
          onChange={(value) => onCssChange(value ?? '')}
        />
      </div>
      {issue && !compact && (
        <div className="shrink-0 border-t border-border px-3 py-1.5 text-caption" role="status">
          <button
            type="button"
            className="cursor-pointer text-danger underline"
            onClick={() => {
              if (editorRef.current) {
                reveal(editorRef.current, {
                  lineNumber: issue.startLineNumber,
                  column: issue.startColumn,
                });
              }
            }}
          >
            Line {issue.startLineNumber}, column {issue.startColumn}. {issue.message}
          </button>
        </div>
      )}
    </div>
  );
});
