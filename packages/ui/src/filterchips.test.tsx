import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  cleanup();
});
import { FilterChips } from './components/FilterChips.js';

const OPTIONS = [
  { value: '7d', label: '7D' },
  { value: '30d', label: '30D' },
  { value: 'month', label: 'Month' },
  { value: 'all', label: 'All' },
];

function renderChips({
  value = '7d',
  onValueChange = vi.fn(),
  options = OPTIONS,
}: {
  readonly value?: string;
  readonly onValueChange?: (value: string) => void;
  readonly options?: typeof OPTIONS;
} = {}) {
  const utils = render(
    <FilterChips label="Range" value={value} onValueChange={onValueChange} options={options} />,
  );
  return { onValueChange, ...utils };
}

describe('FilterChips', () => {
  it('renders one native radio per option inside a labelled group', () => {
    renderChips();
    const group = screen.getByRole('group', { name: 'Range' });
    expect(group.tagName).toBe('FIELDSET');
    const radios = screen.getAllByRole('radio') as HTMLInputElement[];
    expect(radios).toHaveLength(4);
    for (const radio of radios) {
      expect(radio.getAttribute('name')).toBe(radios[0]?.getAttribute('name'));
      expect(radio.type).toBe('radio');
    }
  });

  it('checks exactly the active option', () => {
    renderChips({ value: 'month' });
    expect((screen.getByRole('radio', { name: 'Month' }) as HTMLInputElement).checked).toBe(true);
    expect((screen.getByRole('radio', { name: '7D' }) as HTMLInputElement).checked).toBe(false);
  });

  it('emits the clicked value on change', () => {
    const { onValueChange } = renderChips();
    fireEvent.click(screen.getByRole('radio', { name: '30D' }));
    expect(onValueChange).toHaveBeenCalledWith('30d');
  });

  it('does not re-emit the already-active value', () => {
    const { onValueChange } = renderChips({ value: '7d' });
    fireEvent.click(screen.getByRole('radio', { name: '7D' }));
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it('renders disabled options as disabled radios', () => {
    renderChips({
      options: OPTIONS.map((o) => (o.value === 'all' ? { ...o, disabled: true } : o)),
    });
    expect((screen.getByRole('radio', { name: 'All' }) as HTMLInputElement).disabled).toBe(true);
  });

  it('marks the active chip with non-color styling hooks in addition to tint', () => {
    renderChips({ value: '7d' });
    const chip = screen.getByText('7D');
    expect(chip.className).toContain('font-semibold');
    expect(chip.className).toContain('border-primary');
    const inactive = screen.getByText('30D');
    expect(inactive.className).not.toContain('font-semibold');
  });

  it('wires focus-visible styling through the peer input', () => {
    renderChips();
    const chip = screen.getByText('7D');
    expect(chip.className).toContain('peer-focus-visible:outline-2');
  });
});
