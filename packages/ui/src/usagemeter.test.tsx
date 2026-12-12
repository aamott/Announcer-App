import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { UsageMeter, deriveUsageMeterState } from './components/UsageMeter.js';

afterEach(() => {
  cleanup();
});

function barFill(): HTMLElement {
  const bar = screen.getByRole('progressbar');
  const fill = bar.firstElementChild;
  if (!(fill instanceof HTMLElement)) {
    throw new Error('Expected the meter to render an inner fill element.');
  }
  return fill;
}

describe('UsageMeter', () => {
  it('exposes progressbar semantics with values and label association', () => {
    render(<UsageMeter value={48912} max={100000} label="Included allowance" />);

    const bar = screen.getByRole('progressbar');
    expect(bar.getAttribute('aria-valuemin')).toBe('0');
    expect(bar.getAttribute('aria-valuemax')).toBe('100000');
    expect(bar.getAttribute('aria-valuenow')).toBe('48912');
    expect(bar.getAttribute('aria-valuetext')).toBe('49% used');

    const label = screen.getByText('Included allowance');
    expect(bar.getAttribute('aria-labelledby')).toBe(label.id);
    expect(screen.getByText('49%')).toBeTruthy();
  });

  it('uses the healthy primary fill below the warning threshold', () => {
    render(<UsageMeter value={400} max={1000} label="Included allowance" />);
    expect(barFill().className).toContain('bg-primary');
    expect(barFill().style.width).toBe('40%');
  });

  it('uses the warning fill near the cap and danger at the cap', () => {
    const { rerender } = render(<UsageMeter value={850} max={1000} label="Included allowance" />);
    expect(barFill().className).toContain('bg-warning');
    expect(screen.getByText('85%').className).toContain('text-warning');

    rerender(<UsageMeter value={1000} max={1000} label="Included allowance" />);
    expect(barFill().className).toContain('bg-danger');
    expect(screen.getByText('100%').className).toContain('text-danger');
  });

  it('clamps over-cap display width while reporting the true value', () => {
    render(<UsageMeter value={1200} max={1000} label="Included allowance" />);
    const bar = screen.getByRole('progressbar');
    expect(barFill().style.width).toBe('100%');
    expect(bar.getAttribute('aria-valuenow')).toBe('1000');
    expect(bar.getAttribute('aria-valuetext')).toBe('120% used');
    expect(screen.getByText('120%')).toBeTruthy();
  });

  it('honors a custom warning threshold and a state override', () => {
    const { rerender } = render(
      <UsageMeter value={500} max={1000} warningAt={0.5} label="Included allowance" />,
    );
    expect(barFill().className).toContain('bg-warning');

    rerender(<UsageMeter value={950} max={1000} state="healthy" label="Included allowance" />);
    expect(barFill().className).toContain('bg-primary');
  });

  it('renders the optional description line', () => {
    render(
      <UsageMeter
        value={48912}
        max={100000}
        label="Included allowance"
        description="48,912 used · 51,088 remaining"
      />,
    );
    expect(screen.getByText('48,912 used · 51,088 remaining')).toBeTruthy();
  });

  it('treats a zero cap as healthy when unused and danger when consumed', () => {
    expect(deriveUsageMeterState(0, 0.8)).toBe('healthy');

    const { rerender } = render(<UsageMeter value={0} max={0} label="Included allowance" />);
    expect(barFill().className).toContain('bg-primary');
    expect(screen.getByRole('progressbar').getAttribute('aria-valuemax')).toBe('1');
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('0');

    rerender(<UsageMeter value={5} max={0} label="Included allowance" />);
    expect(barFill().className).toContain('bg-danger');
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('1');
  });
});
