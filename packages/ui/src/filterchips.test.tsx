import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FilterChips } from './components/FilterChips.js';

afterEach(() => {
  cleanup();
});

const OPTIONS = [
  { value: 'all', label: 'All' },
  { value: 'live', label: 'Live' },
  { value: 'draft', label: 'Draft' },
  { value: 'archived', label: 'Archived' },
] as const;

function ControlledChips({
  initialValue = 'live',
  onValueChange,
  disabledValue,
}: {
  readonly initialValue?: string;
  readonly onValueChange?: (value: string) => void;
  readonly disabledValue?: string;
}) {
  const [value, setValue] = useState(initialValue);
  return (
    <FilterChips
      label="Status"
      value={value}
      onValueChange={(next) => {
        setValue(next);
        onValueChange?.(next);
      }}
      options={OPTIONS.map((option) => ({
        ...option,
        disabled: option.value === disabledValue,
      }))}
    />
  );
}

function chip(name: string): HTMLButtonElement {
  return screen.getByRole('radio', { name }) as HTMLButtonElement;
}

describe('FilterChips', () => {
  it('renders a labelled radiogroup with exactly one checked radio chip', () => {
    render(<ControlledChips />);

    expect(screen.getByRole('radiogroup', { name: 'Status' })).toBeTruthy();
    const radios = screen.getAllByRole('radio');
    expect(radios.length).toBe(4);
    expect(chip('Live').getAttribute('aria-checked')).toBe('true');
    expect(chip('All').getAttribute('aria-checked')).toBe('false');
  });

  it('uses roving tabindex: only the active chip is in the tab order', () => {
    render(<ControlledChips />);

    expect(chip('Live').tabIndex).toBe(0);
    expect(chip('All').tabIndex).toBe(-1);
    expect(chip('Draft').tabIndex).toBe(-1);
  });

  it('selects on click', () => {
    const onValueChange = vi.fn();
    render(<ControlledChips onValueChange={onValueChange} />);

    fireEvent.click(chip('Draft'));

    expect(onValueChange).toHaveBeenCalledWith('draft');
    expect(chip('Draft').getAttribute('aria-checked')).toBe('true');
    expect(chip('Draft').tabIndex).toBe(0);
    expect(chip('Live').tabIndex).toBe(-1);
  });

  it('moves focus and selection together with arrow keys, wrapping around', () => {
    const onValueChange = vi.fn();
    render(<ControlledChips initialValue="live" onValueChange={onValueChange} />);

    chip('Live').focus();
    fireEvent.keyDown(chip('Live'), { key: 'ArrowRight' });
    expect(onValueChange).toHaveBeenLastCalledWith('draft');
    expect(document.activeElement).toBe(chip('Draft'));
    expect(chip('Draft').getAttribute('aria-checked')).toBe('true');

    fireEvent.keyDown(chip('Draft'), { key: 'ArrowRight' });
    expect(document.activeElement).toBe(chip('Archived'));

    // Wrap past the end back to the first chip.
    fireEvent.keyDown(chip('Archived'), { key: 'ArrowRight' });
    expect(document.activeElement).toBe(chip('All'));

    // ArrowUp/ArrowLeft move backwards, wrapping past the start.
    fireEvent.keyDown(chip('All'), { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(chip('Archived'));
  });

  it('supports Home and End', () => {
    render(<ControlledChips initialValue="live" />);

    chip('Live').focus();
    fireEvent.keyDown(chip('Live'), { key: 'End' });
    expect(document.activeElement).toBe(chip('Archived'));

    fireEvent.keyDown(chip('Archived'), { key: 'Home' });
    expect(document.activeElement).toBe(chip('All'));
  });

  it('skips disabled chips during arrow-key movement', () => {
    render(<ControlledChips initialValue="live" disabledValue="draft" />);

    chip('Live').focus();
    fireEvent.keyDown(chip('Live'), { key: 'ArrowRight' });

    expect(document.activeElement).toBe(chip('Archived'));
    expect((chip('Draft') as HTMLButtonElement).disabled).toBe(true);
  });

  it('keeps the group keyboard-reachable when the active chip is disabled', () => {
    render(<ControlledChips initialValue="draft" disabledValue="draft" />);

    // Fallback tab stop is the first enabled chip.
    expect(chip('All').tabIndex).toBe(0);
    expect(chip('Draft').tabIndex).toBe(-1);
  });

  it('does not emit when clicking the already-active chip', () => {
    const onValueChange = vi.fn();
    render(<ControlledChips onValueChange={onValueChange} />);

    fireEvent.click(chip('Live'));
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it('marks the active chip with non-color styling (weight and tinted surface slots)', () => {
    render(<ControlledChips />);

    const active = chip('Live');
    expect(active.className).toContain('font-semibold');
    expect(active.className).toContain('bg-primary-subtle');
    expect(active.className).toContain('border-primary');
  });
});
