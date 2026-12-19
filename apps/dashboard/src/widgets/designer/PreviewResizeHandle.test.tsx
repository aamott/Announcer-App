import { useRef } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PreviewResizeHandle } from './PreviewResizeHandle.js';

function renderHandle(options?: {
  ratio?: number;
  onRatioChange?: (next: number) => void;
  onDraggingChange?: (dragging: boolean) => void;
  containerHeight?: number;
}) {
  const onRatioChange = options?.onRatioChange ?? vi.fn();
  const containerHeight = options?.containerHeight ?? 1000;

  function Fixture() {
    const containerRef = useRef<HTMLDivElement | null>(null);
    return (
      <div
        ref={(node) => {
          containerRef.current = node;
          if (node) {
            node.getBoundingClientRect = () => ({ height: containerHeight }) as DOMRect;
          }
        }}
      >
        <PreviewResizeHandle
          ratio={options?.ratio ?? 0.5}
          onRatioChange={onRatioChange}
          onDraggingChange={options?.onDraggingChange ?? vi.fn()}
          containerRef={containerRef}
        />
      </div>
    );
  }

  render(<Fixture />);
  return {
    handle: screen.getByRole('separator', { name: 'Resize preview height' }),
    onRatioChange,
  };
}

describe('PreviewResizeHandle', () => {
  it('exposes separator semantics with the ratio as an integer percentage', () => {
    const { handle } = renderHandle({ ratio: 0.42 });
    expect(handle).toHaveAttribute('aria-orientation', 'horizontal');
    expect(handle).toHaveAttribute('aria-valuemin', '20');
    expect(handle).toHaveAttribute('aria-valuemax', '75');
    expect(handle).toHaveAttribute('aria-valuenow', '42');
  });

  it('steps the ratio with ArrowUp/ArrowDown', () => {
    const { handle, onRatioChange } = renderHandle({ ratio: 0.5 });
    fireEvent.keyDown(handle, { key: 'ArrowDown' });
    expect(onRatioChange).toHaveBeenLastCalledWith(0.55);
    fireEvent.keyDown(handle, { key: 'ArrowUp' });
    expect(onRatioChange).toHaveBeenLastCalledWith(0.45);
  });

  it('clamps keyboard stepping to the limits', () => {
    const { handle, onRatioChange } = renderHandle({ ratio: 0.74 });
    fireEvent.keyDown(handle, { key: 'ArrowDown' });
    expect(onRatioChange).toHaveBeenLastCalledWith(0.75);
  });

  it('jumps to the limits with Home/End', () => {
    const { handle, onRatioChange } = renderHandle({ ratio: 0.5 });
    fireEvent.keyDown(handle, { key: 'Home' });
    expect(onRatioChange).toHaveBeenLastCalledWith(0.2);
    fireEvent.keyDown(handle, { key: 'End' });
    expect(onRatioChange).toHaveBeenLastCalledWith(0.75);
  });

  it('resets to 50% on Enter and double-click', () => {
    const { handle, onRatioChange } = renderHandle({ ratio: 0.3 });
    fireEvent.keyDown(handle, { key: 'Enter' });
    expect(onRatioChange).toHaveBeenLastCalledWith(0.5);
    fireEvent.doubleClick(handle);
    expect(onRatioChange).toHaveBeenLastCalledWith(0.5);
  });

  it('drags vertically against the container height and reports dragging', () => {
    const onRatioChange = vi.fn();
    const onDraggingChange = vi.fn();
    const { handle } = renderHandle({ onRatioChange, onDraggingChange });

    fireEvent.pointerDown(handle, { clientY: 500, pointerId: 1 });
    expect(onDraggingChange).toHaveBeenCalledWith(true);
    fireEvent.pointerMove(handle, { clientY: 400, pointerId: 1 });
    expect(onRatioChange).toHaveBeenLastCalledWith(0.4);
    fireEvent.pointerUp(handle, { pointerId: 1 });
    expect(onDraggingChange).toHaveBeenCalledWith(false);
  });

  it('clamps drags to min/max and ignores moves without an active drag', () => {
    const onRatioChange = vi.fn();
    const { handle } = renderHandle({ onRatioChange, containerHeight: 1000 });

    fireEvent.pointerMove(handle, { clientY: 10, pointerId: 1 });
    expect(onRatioChange).not.toHaveBeenCalled();

    fireEvent.pointerDown(handle, { clientY: 500, pointerId: 1 });
    fireEvent.pointerMove(handle, { clientY: -5000, pointerId: 1 });
    expect(onRatioChange).toHaveBeenLastCalledWith(0.2);
    fireEvent.pointerMove(handle, { clientY: 9000, pointerId: 1 });
    expect(onRatioChange).toHaveBeenLastCalledWith(0.75);
    fireEvent.lostPointerCapture(handle, { pointerId: 1 });
  });
});
