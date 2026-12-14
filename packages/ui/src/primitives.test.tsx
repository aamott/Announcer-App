import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AlertBanner,
  Checklist,
  ChecklistItem,
  ConfirmDialog,
  CopyButton,
  FormField,
  Input,
  Switch,
  Tab,
  TabList,
  TabPanel,
  Tabs,
} from './index.js';

afterEach(() => {
  cleanup();
});

function buttonContaining(text: string): HTMLButtonElement {
  const button = screen.getByText(text).closest('button');
  if (!button) {
    throw new Error(`Expected "${text}" to be inside a button.`);
  }
  return button;
}

describe('FormField', () => {
  it('connects label, help, error, required, and invalid state to the control', () => {
    render(
      <FormField label="Email" help="Use a work email." error="Email is required." required>
        {(controlProps) => <Input {...controlProps} />}
      </FormField>,
    );

    const input = screen.getByLabelText(/Email/) as HTMLInputElement;
    const help = screen.getByText('Use a work email.');
    const error = screen.getByText('Email is required.');

    expect(input.required).toBe(true);
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.getAttribute('aria-describedby')).toBe(`${help.id} ${error.id}`);
  });
});

describe('AlertBanner', () => {
  it('uses alert semantics for urgent tones and status semantics for passive tones', () => {
    const { rerender } = render(<AlertBanner tone="danger">Payment failed.</AlertBanner>);
    expect(screen.getByRole('alert').textContent).toContain('Payment failed.');

    rerender(<AlertBanner tone="success">Payment method saved.</AlertBanner>);
    expect(screen.getByRole('status').textContent).toContain('Payment method saved.');
  });
});

describe('CopyButton', () => {
  it('announces a failed copy and lets the visitor retry successfully', async () => {
    const copyAction = vi
      .fn()
      .mockRejectedValueOnce(new Error('Clipboard denied'))
      .mockResolvedValueOnce(undefined);
    render(<CopyButton text="https://example.com/embed.js" copyAction={copyAction} />);
    fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
    const failed = await screen.findByRole('button', { name: 'Copy failed' });
    fireEvent.click(failed);
    await screen.findByRole('button', { name: 'Copied' });
    expect(copyAction).toHaveBeenCalledTimes(2);
  });

  it.each([true, false])('handles native clipboard availability (%s)', async (available) => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: available ? { writeText } : undefined });
    try {
      render(<CopyButton text="https://example.com/embed.js" resetDelay={0} />);
      fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
      await screen.findByRole('button', { name: available ? 'Copied' : 'Copy failed' });
      expect(writeText).toHaveBeenCalledTimes(available ? 1 : 0);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('leaves the clipboard alone when the click is canceled', () => {
    const copyAction = vi.fn();
    render(
      <CopyButton
        text="example"
        copyAction={copyAction}
        onClick={(event) => event.preventDefault()}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
    expect(copyAction).not.toHaveBeenCalled();
  });

  it('copies text and exposes copied feedback in a live region', async () => {
    const copyAction = vi.fn((_: string) => Promise.resolve());
    render(
      <CopyButton text="https://example.com/embed.js" copyAction={copyAction}>
        Copy embed URL
      </CopyButton>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Copy embed URL' }));

    expect(copyAction).toHaveBeenCalledWith('https://example.com/embed.js');
    expect(await screen.findByText('Copied')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Copied' })).toBeTruthy();
  });
});

describe('ConfirmDialog', () => {
  it('handles destructive, loading, cancellation, and confirmation states', () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    const { rerender } = render(
      <ConfirmDialog
        open
        destructive
        loading
        title="Delete widget?"
        description="This cannot be undone."
        confirmLabel="Delete"
        onConfirm={onConfirm}
        onCancel={onCancel}
      />,
    );

    expect(screen.getByRole('alertdialog').getAttribute('aria-modal')).toBe('true');
    expect(screen.getByRole('status').getAttribute('aria-label')).toBe('Loading');
    expect(buttonContaining('Delete').disabled).toBe(true);
    expect(buttonContaining('Cancel').disabled).toBe(true);

    rerender(
      <ConfirmDialog
        open
        destructive
        title="Delete widget?"
        description="This cannot be undone."
        confirmLabel="Delete"
        onConfirm={onConfirm}
        onCancel={onCancel}
      />,
    );

    const cancelButton = buttonContaining('Cancel');
    const confirmButton = buttonContaining('Delete');
    expect(cancelButton.disabled).toBe(false);
    expect(confirmButton.disabled).toBe(false);
    expect(confirmButton.className).toContain('bg-danger');
    expect(document.activeElement).toBe(cancelButton);

    fireEvent.keyDown(cancelButton, { key: 'Escape' });
    expect(onCancel).toHaveBeenCalledTimes(1);

    fireEvent.click(confirmButton);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});

describe('Tabs', () => {
  it('links tabs and panels and implements skipping keyboard navigation', () => {
    render(
      <Tabs defaultValue="one">
        <TabList>
          <Tab value="one">One</Tab>
          <Tab value="two">Two</Tab>
          <Tab value="three" disabled>
            Three
          </Tab>
        </TabList>
        <TabPanel value="one">Panel one</TabPanel>
        <TabPanel value="two">Panel two</TabPanel>
        <TabPanel value="three">Panel three</TabPanel>
      </Tabs>,
    );

    const one = screen.getByRole('tab', { name: 'One' });
    const two = screen.getByRole('tab', { name: 'Two' });
    const panelOne = screen.getByText('Panel one');
    const panelTwo = screen.getByText('Panel two');

    expect(one.getAttribute('aria-selected')).toBe('true');
    expect(one.getAttribute('aria-controls')).toBe(panelOne.id);
    expect(panelOne.getAttribute('aria-labelledby')).toBe(one.id);
    expect((panelTwo as HTMLDivElement).hidden).toBe(true);

    one.focus();
    fireEvent.keyDown(one, { key: 'ArrowRight' });
    expect(two.getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(two);
    expect((panelOne as HTMLDivElement).hidden).toBe(true);
    expect((panelTwo as HTMLDivElement).hidden).toBe(false);

    fireEvent.keyDown(two, { key: 'ArrowRight' });
    expect(one.getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(one);
  });
});

describe('Checklist', () => {
  it('preserves list semantics and exposes current-step status', () => {
    render(
      <Checklist>
        <ChecklistItem status="current" title="Verify domain ownership">
          Required before publishing.
        </ChecklistItem>
      </Checklist>,
    );

    expect(screen.getByRole('list')).toBeTruthy();
    const item = screen.getByText('Verify domain ownership').closest('li');
    expect(item?.getAttribute('aria-current')).toBe('step');
    expect(screen.getByText(/Current:/)).toBeTruthy();
  });
});

describe('Switch', () => {
  it('uses a labelled native checkbox and reports checked changes', () => {
    const onCheckedChange = vi.fn();
    render(<Switch label="Enable publish protection" onCheckedChange={onCheckedChange} />);

    const checkbox = screen.getByRole('checkbox', {
      name: 'Enable publish protection',
    }) as HTMLInputElement;
    expect(checkbox.checked).toBe(false);

    fireEvent.click(checkbox);

    expect(checkbox.checked).toBe(true);
    expect(onCheckedChange).toHaveBeenCalledWith(true);
  });
});
