import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SearchInput } from './components/SearchInput.js';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function ControlledSearch({ onValueChange }: { readonly onValueChange: (value: string) => void }) {
  const [value, setValue] = useState('');
  return (
    <SearchInput
      label="Search widgets"
      placeholder="Search widgets…"
      value={value}
      onValueChange={(next) => {
        setValue(next);
        onValueChange(next);
      }}
    />
  );
}

describe('SearchInput', () => {
  it('labels the input accessibly and renders type search', () => {
    render(<SearchInput label="Search widgets" value="" onValueChange={() => undefined} />);

    const input = screen.getByLabelText('Search widgets') as HTMLInputElement;
    expect(input.type).toBe('search');
  });

  it('debounces typing before emitting onValueChange', () => {
    vi.useFakeTimers();
    const onValueChange = vi.fn();
    render(<ControlledSearch onValueChange={onValueChange} />);

    const input = screen.getByLabelText('Search widgets');
    fireEvent.change(input, { target: { value: 'ban' } });

    // Immediate local echo, no emission yet.
    expect((input as HTMLInputElement).value).toBe('ban');
    expect(onValueChange).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(299);
    });
    expect(onValueChange).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(onValueChange).toHaveBeenCalledTimes(1);
    expect(onValueChange).toHaveBeenCalledWith('ban');
  });

  it('collapses rapid typing into a single emission', () => {
    vi.useFakeTimers();
    const onValueChange = vi.fn();
    render(<ControlledSearch onValueChange={onValueChange} />);

    const input = screen.getByLabelText('Search widgets');
    fireEvent.change(input, { target: { value: 'b' } });
    act(() => {
      vi.advanceTimersByTime(100);
    });
    fireEvent.change(input, { target: { value: 'ba' } });
    act(() => {
      vi.advanceTimersByTime(100);
    });
    fireEvent.change(input, { target: { value: 'ban' } });
    act(() => {
      vi.advanceTimersByTime(300);
    });

    expect(onValueChange).toHaveBeenCalledTimes(1);
    expect(onValueChange).toHaveBeenCalledWith('ban');
  });

  it('shows a clear button only when non-empty and clears immediately without debounce', () => {
    vi.useFakeTimers();
    const onValueChange = vi.fn();
    render(<ControlledSearch onValueChange={onValueChange} />);

    expect(screen.queryByRole('button', { name: 'Clear search' })).toBeNull();

    const input = screen.getByLabelText('Search widgets');
    fireEvent.change(input, { target: { value: 'banner' } });

    const clearButton = screen.getByRole('button', { name: 'Clear search' });
    fireEvent.click(clearButton);

    // Immediate emission — no timer advance needed.
    expect(onValueChange).toHaveBeenCalledWith('');
    expect((input as HTMLInputElement).value).toBe('');
    expect(screen.queryByRole('button', { name: 'Clear search' })).toBeNull();
    // Focus returns to the input because the button unmounts.
    expect(document.activeElement).toBe(input);
  });

  it('clears on Escape and emits immediately', () => {
    vi.useFakeTimers();
    const onValueChange = vi.fn();
    render(<ControlledSearch onValueChange={onValueChange} />);

    const input = screen.getByLabelText('Search widgets');
    fireEvent.change(input, { target: { value: 'banner' } });
    fireEvent.keyDown(input, { key: 'Escape' });

    expect(onValueChange).toHaveBeenCalledWith('');
    expect((input as HTMLInputElement).value).toBe('');
  });

  it('syncs external value resets without clobbering in-progress typing', () => {
    vi.useFakeTimers();
    const onValueChange = vi.fn();
    const { rerender } = render(
      <SearchInput label="Search widgets" value="start" onValueChange={onValueChange} />,
    );

    const input = screen.getByLabelText('Search widgets') as HTMLInputElement;
    expect(input.value).toBe('start');

    // External reset (e.g. "Clear all filters") replaces the draft.
    rerender(<SearchInput label="Search widgets" value="" onValueChange={onValueChange} />);
    expect(input.value).toBe('');

    // User types; the debounced emission round-trips the same value, and the
    // draft must not be reset while further typing is in progress.
    fireEvent.change(input, { target: { value: 'ab' } });
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(onValueChange).toHaveBeenCalledWith('ab');
    // Consumer commits the debounced value back (same string) — no visible change.
    rerender(<SearchInput label="Search widgets" value="ab" onValueChange={onValueChange} />);
    fireEvent.change(input, { target: { value: 'abc' } });
    expect(input.value).toBe('abc');
  });
});
