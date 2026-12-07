import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Sheet } from './components/Sheet.js';

afterEach(() => {
  cleanup();
});

/** Controlled harness mirroring real usage: a trigger button toggling the sheet. */
function Harness({ onClose = vi.fn() }: { readonly onClose?: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Open filters
      </button>
      <Sheet
        open={open}
        title="Filters"
        onClose={() => {
          onClose();
          setOpen(false);
        }}
      >
        <label htmlFor="status-filter">Status</label>
        <select id="status-filter">
          <option>All</option>
        </select>
        <button type="button">Apply</button>
      </Sheet>
    </>
  );
}

function openSheet(): HTMLElement {
  const trigger = screen.getByRole('button', { name: 'Open filters' });
  trigger.focus();
  fireEvent.click(trigger);
  return screen.getByRole('dialog');
}

describe('Sheet', () => {
  it('renders nothing while closed', () => {
    render(
      <Sheet open={false} title="Filters" onClose={vi.fn()}>
        Body
      </Sheet>,
    );
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('exposes modal dialog semantics labelled by the title', () => {
    render(
      <Sheet open title="Filters" onClose={vi.fn()}>
        Body
      </Sheet>,
    );
    const dialog = screen.getByRole('dialog');
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    const title = screen.getByText('Filters');
    expect(dialog.getAttribute('aria-labelledby')).toBe(title.id);
  });

  it('moves focus into the sheet on open', () => {
    render(<Harness />);
    openSheet();
    const closeButton = screen.getByRole('button', { name: 'Close' });
    expect(document.activeElement).toBe(closeButton);
  });

  it('closes on Escape and returns focus to the trigger', () => {
    const onClose = vi.fn();
    render(<Harness onClose={onClose} />);
    openSheet();

    fireEvent.keyDown(document.activeElement as Element, { key: 'Escape' });

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Open filters' }));
  });

  it('closes on backdrop click but not on panel clicks', () => {
    const onClose = vi.fn();
    render(<Harness onClose={onClose} />);
    const dialog = openSheet();

    fireEvent.click(dialog);
    expect(onClose).not.toHaveBeenCalled();

    const overlay = dialog.parentElement;
    expect(overlay).toBeTruthy();
    fireEvent.click(overlay as Element);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('traps Tab focus within the sheet', () => {
    render(<Harness />);
    openSheet();

    const closeButton = screen.getByRole('button', { name: 'Close' });
    const select = screen.getByLabelText('Status');
    const apply = screen.getByRole('button', { name: 'Apply' });

    // Close button is first in tab order; forward tab order is close → select → apply.
    expect(document.activeElement).toBe(closeButton);

    apply.focus();
    fireEvent.keyDown(apply, { key: 'Tab' });
    expect(document.activeElement).toBe(closeButton);

    fireEvent.keyDown(closeButton, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(apply);

    // Mid-sequence elements are not at a trap boundary: the handler leaves
    // focus untouched so normal tab order applies inside the sheet.
    select.focus();
    fireEvent.keyDown(select, { key: 'Tab' });
    expect(document.activeElement).toBe(select);
  });

  it('returns focus to the previously focused element after close-button dismissal', () => {
    render(<Harness />);
    openSheet();

    fireEvent.click(screen.getByRole('button', { name: 'Close' }));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Open filters' }));
  });

  it('exposes optional description copy and keeps footer content in the focusable dialog', () => {
    render(
      <Sheet
        open
        title="Share widget"
        description="People can work only on this widget."
        footer={<button type="button">Footer action</button>}
        onClose={vi.fn()}
      >
        Body
      </Sheet>,
    );

    const dialog = screen.getByRole('dialog');
    const description = screen.getByText('People can work only on this widget.');
    expect(dialog.getAttribute('aria-describedby')).toBe(description.id);
    expect(screen.getByRole('button', { name: 'Footer action' })).toBeTruthy();
  });
});
