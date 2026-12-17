/**
 * Compact drag handle that resizes the preview/editor split on stacked
 * (sub-`lg`) layouts. Rendered inline inside the middle-bar rows so it costs
 * zero extra height; hidden at `lg` where the columns are side-by-side.
 *
 * It is a focusable `role="separator"` widget: pointer dragging with pointer
 * capture adjusts the ratio against the shared workspace container, arrow keys
 * step by 5%, Home/End jump to the limits, and double-click or Enter/Space
 * resets to a 50/50 split.
 */
import { useRef } from 'react';
import type {
  KeyboardEvent as ReactKeyboardEvent,
  PointerEvent as ReactPointerEvent,
  RefObject,
} from 'react';

export interface PreviewResizeHandleProps {
  /** Current preview share of the workspace height (0–1). */
  readonly ratio: number;
  readonly minRatio?: number;
  readonly maxRatio?: number;
  readonly onRatioChange: (next: number) => void;
  /** Reports drag start/end so the preview iframe can drop pointer events. */
  readonly onDraggingChange?: (dragging: boolean) => void;
  /** The flex workspace whose height the ratio is measured against. */
  readonly containerRef: RefObject<HTMLDivElement | null>;
}

export function PreviewResizeHandle({
  ratio,
  minRatio = 0.2,
  maxRatio = 0.75,
  onRatioChange,
  onDraggingChange,
  containerRef,
}: PreviewResizeHandleProps) {
  const dragRef = useRef<{ startY: number; startRatio: number } | null>(null);

  const clamp = (value: number) => Math.min(maxRatio, Math.max(minRatio, value));

  function handlePointerDown(event: ReactPointerEvent<HTMLButtonElement>) {
    dragRef.current = { startY: event.clientY, startRatio: ratio };
    event.currentTarget.setPointerCapture?.(event.pointerId);
    onDraggingChange?.(true);
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLButtonElement>) {
    const drag = dragRef.current;
    if (!drag) return;
    const height = containerRef.current?.getBoundingClientRect().height;
    if (!height) return;
    onRatioChange(clamp(drag.startRatio + (event.clientY - drag.startY) / height));
  }

  function endDrag() {
    if (!dragRef.current) return;
    dragRef.current = null;
    onDraggingChange?.(false);
  }

  function handleKeyDown(event: ReactKeyboardEvent<HTMLButtonElement>) {
    let next: number | null = null;
    if (event.key === 'ArrowUp') next = ratio - 0.05;
    else if (event.key === 'ArrowDown') next = ratio + 0.05;
    else if (event.key === 'Home') next = minRatio;
    else if (event.key === 'End') next = maxRatio;
    else if (event.key === 'Enter' || event.key === ' ') next = 0.5;
    if (next === null) return;
    event.preventDefault();
    onRatioChange(clamp(next));
  }

  return (
    <button
      type="button"
      role="separator"
      aria-orientation="horizontal"
      aria-label="Resize preview height"
      aria-valuemin={Math.round(minRatio * 100)}
      aria-valuemax={Math.round(maxRatio * 100)}
      aria-valuenow={Math.round(ratio * 100)}
      className="
        inline-flex size-7 shrink-0 cursor-ns-resize touch-none items-center justify-center
        rounded-control border border-border bg-canvas text-muted transition-feedback
        hover:text-foreground
        focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary
        lg:hidden
      "
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onLostPointerCapture={endDrag}
      onDoubleClick={() => onRatioChange(clamp(0.5))}
      onKeyDown={handleKeyDown}
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="size-3.5"
        aria-hidden="true"
      >
        <path d="m7 9 5-5 5 5" />
        <path d="m7 15 5 5 5-5" />
      </svg>
    </button>
  );
}
