import { useEffect, useId, useRef, useState } from 'react';
import type { InputHTMLAttributes, KeyboardEvent as ReactKeyboardEvent } from 'react';
import { controlVariants } from '../variants/controls.js';
import { cn } from '../utils/cn.js';

export interface SearchInputProps extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'type' | 'value' | 'onChange'
> {
  /** Current committed search value (controlled). */
  readonly value: string;
  /**
   * Debounced change callback. Fires `debounceMs` after typing stops, and
   * fires immediately (skipping the debounce) when the field is cleared via
   * the clear button or Escape.
   */
  readonly onValueChange: (value: string) => void;
  /** Debounce delay in milliseconds. Defaults to 300. */
  readonly debounceMs?: number;
  /**
   * Accessible label. Rendered as a visually hidden `<label>` because search
   * fields are conventionally identified by their icon and placeholder —
   * never rely on placeholder alone.
   */
  readonly label: string;
  /** Accessible name of the clear button. Defaults to "Clear search". */
  readonly clearLabel?: string;
}

/**
 * Debounced search field with a clear button and Escape-to-clear.
 *
 * Typing is instant locally (the input never lags) while `onValueChange` is
 * debounced for expensive filtering or URL syncing. Clearing — via the clear
 * button or the Escape key — emits immediately and keeps focus in the input.
 * External `value` changes (e.g. a "Clear all filters" action) re-sync the
 * displayed text without clobbering in-progress typing.
 *
 * @example
 * ```tsx
 * <SearchInput
 *   label="Search widgets"
 *   placeholder="Search widgets…"
 *   value={query}
 *   onValueChange={setQuery}
 * />
 * ```
 */
export function SearchInput({
  value,
  onValueChange,
  debounceMs = 300,
  label,
  clearLabel = 'Clear search',
  className,
  id,
  onKeyDown,
  ...rest
}: SearchInputProps) {
  const generatedId = useId().replace(/:/g, '');
  const inputId = id ?? `search-${generatedId}`;

  const [draft, setDraft] = useState(value);
  const lastEmitted = useRef(value);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const inputRef = useRef<HTMLInputElement | null>(null);

  // Re-sync the draft when the committed value changes from outside
  // (anything we emitted ourselves already matches the draft).
  useEffect(() => {
    if (value !== lastEmitted.current) {
      lastEmitted.current = value;
      setDraft(value);
    }
  }, [value]);

  // Drop pending debounced emissions on unmount.
  useEffect(() => {
    return () => {
      clearTimeout(timer.current);
    };
  }, []);

  const emitNow = (next: string) => {
    clearTimeout(timer.current);
    lastEmitted.current = next;
    onValueChange(next);
  };

  const handleChange = (next: string) => {
    setDraft(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      emitNow(next);
    }, debounceMs);
  };

  const clear = () => {
    setDraft('');
    emitNow('');
  };

  const handleClearClick = () => {
    clear();
    // The clear button unmounts once the draft is empty; without this,
    // keyboard users would lose focus to <body>.
    inputRef.current?.focus();
  };

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    onKeyDown?.(event);
    if (!event.defaultPrevented && event.key === 'Escape' && draft !== '') {
      event.preventDefault();
      clear();
    }
  };

  return (
    <div className="relative">
      <label htmlFor={inputId} className="sr-only">
        {label}
      </label>
      <svg
        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted"
        viewBox="0 0 20 20"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        aria-hidden="true"
      >
        <circle cx="9" cy="9" r="5.5" />
        <path d="m13.5 13.5 3.5 3.5" />
      </svg>
      <input
        {...rest}
        ref={inputRef}
        id={inputId}
        type="search"
        value={draft}
        onChange={(event) => handleChange(event.target.value)}
        onKeyDown={handleKeyDown}
        className={cn(controlVariants(), 'h-9 pr-8 pl-9', className)}
      />
      {draft !== '' ? (
        <button
          type="button"
          aria-label={clearLabel}
          onClick={handleClearClick}
          className="
            absolute top-1/2 right-1.5 flex size-6 -translate-y-1/2 cursor-pointer items-center
            justify-center rounded-control text-muted transition-feedback
            hover:text-foreground
            focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary
          "
        >
          <svg
            className="size-3.5"
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d="m5 5 10 10M15 5 5 15" />
          </svg>
        </button>
      ) : null}
    </div>
  );
}
