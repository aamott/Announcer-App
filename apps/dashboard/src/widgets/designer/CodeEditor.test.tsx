import { act, fireEvent, render, screen } from '@testing-library/react';
import { useEffect, useRef } from 'react';
import type { OnMount, OnValidate } from '@monaco-editor/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CodeEditor } from './CodeEditor.js';

const mock = vi.hoisted(() => ({
  positionAt: vi.fn((offset: number) => ({ lineNumber: 3, column: offset })),
  setPosition: vi.fn(),
  reveal: vi.fn(),
  focus: vi.fn(),
  validate: vi.fn<(markers: Parameters<OnValidate>[0]) => void>(),
}));
vi.mock('./monacoSetup.js', () => ({}));
vi.mock('monaco-editor', () => ({ MarkerSeverity: { Error: 8 } }));
vi.mock('@monaco-editor/react', () => ({
  default: function MockMonaco({
    onMount,
    onValidate,
  }: {
    onMount: OnMount;
    onValidate: OnValidate;
  }) {
    const mount = useRef(onMount);
    useEffect(() => {
      mount.current(
        {
          getModel: () => ({ getPositionAt: mock.positionAt }),
          setPosition: mock.setPosition,
          revealPositionInCenterIfOutsideViewport: mock.reveal,
          focus: mock.focus,
          addCommand: vi.fn(),
          onDidDispose: vi.fn(),
        } as unknown as Parameters<OnMount>[0],
        {
          KeyMod: { CtrlCmd: 2048 },
          KeyCode: { KeyS: 49 },
          languages: { registerCompletionItemProvider: vi.fn() },
        } as unknown as Parameters<OnMount>[1],
      );
    }, []); // Simulate Monaco invoking onMount once.
    mock.validate.mockImplementation(onValidate);
    return <textarea aria-label="CSS source" />;
  },
}));

const props = {
  cssText: '.announceit-widget { color red; }',
  onCssChange: vi.fn(),
  onSave: vi.fn(),
};
const error = {
  severity: 8,
  message: 'Colon expected',
  startLineNumber: 4,
  startColumn: 19,
} as Parameters<OnValidate>[0][number];

beforeEach(() => vi.clearAllMocks());

describe('Monaco CSS controls', () => {
  it('reveals the selected override on lazy mount and when selecting another rule', () => {
    const { rerender } = render(<CodeEditor {...props} location={{ offset: 8 }} />);
    expect(mock.positionAt).toHaveBeenCalledWith(8);
    expect(mock.setPosition).toHaveBeenCalledWith({ lineNumber: 3, column: 8 });
    rerender(<CodeEditor {...props} location={{ offset: 14 }} />);
    expect(mock.reveal).toHaveBeenLastCalledWith({ lineNumber: 3, column: 14 });
    expect(mock.focus).toHaveBeenCalled();
  });

  it('opens the parser error at its source position and clears it after correction', () => {
    render(<CodeEditor {...props} autoFocus />);
    act(() => mock.validate([{ ...error, severity: 4 }, error]));
    fireEvent.click(screen.getByRole('button', { name: 'Line 4, column 19. Colon expected' }));
    expect(mock.setPosition).toHaveBeenCalledWith({ lineNumber: 4, column: 19 });
    expect(mock.reveal).toHaveBeenCalledWith({ lineNumber: 4, column: 19 });
    act(() => mock.validate([]));
    expect(screen.queryByRole('button', { name: /colon expected/i })).not.toBeInTheDocument();
  });
});
