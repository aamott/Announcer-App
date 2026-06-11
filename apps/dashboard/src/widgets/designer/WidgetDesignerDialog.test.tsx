import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { WidgetConfig } from '@announceit/types';

// Monaco is mocked with a plain textarea so the suite stays fast + offline.
vi.mock('@monaco-editor/react', () => ({
  default: ({
    value,
    onChange,
  }: {
    value: string;
    onChange?: (value: string | undefined) => void;
  }) => (
    <textarea aria-label="code editor" value={value} onChange={(e) => onChange?.(e.target.value)} />
  ),
}));

const { WidgetDesignerDialog } = await import('./WidgetDesignerDialog.js');

function baseConfig(): WidgetConfig {
  return { themeId: 'default', tokens: {}, customCss: null, customHtml: null };
}

describe('WidgetDesignerDialog', () => {
  it('renders an accessible modal labelled by its title', () => {
    render(
      <WidgetDesignerDialog
        widgetName="Product updates"
        config={baseConfig()}
        onClose={vi.fn()}
        onSave={vi.fn()}
      />,
    );
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByText(/Customize — Product updates/)).toBeInTheDocument();
  });

  it('keeps Save/Discard disabled until there are changes, then saves the config', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(
      <WidgetDesignerDialog widgetName="W" config={baseConfig()} onClose={vi.fn()} onSave={onSave} />,
    );

    expect(screen.getByRole('button', { name: 'Save design' })).toBeDisabled();

    // Switching theme makes the draft dirty.
    fireEvent.click(screen.getByRole('radio', { name: /Midnight/ }));
    const save = screen.getByRole('button', { name: 'Save design' });
    expect(save).toBeEnabled();

    fireEvent.click(save);
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(onSave.mock.calls[0]![0]).toMatchObject({ themeId: 'midnight' });
    expect(await screen.findByText('Design saved.')).toBeInTheDocument();
  });

  it('confirms before discarding unsaved changes and then reverts', async () => {
    render(
      <WidgetDesignerDialog widgetName="W" config={baseConfig()} onClose={vi.fn()} onSave={vi.fn()} />,
    );

    fireEvent.click(screen.getByRole('radio', { name: /Midnight/ }));
    expect((screen.getByRole('radio', { name: /Midnight/ }) as HTMLInputElement).checked).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Discard changes' }));
    // A confirmation appears; confirming reverts to the saved theme.
    fireEvent.click(screen.getByRole('button', { name: 'Yes, discard' }));

    expect((screen.getByRole('radio', { name: /Default/ }) as HTMLInputElement).checked).toBe(true);
    expect(screen.getByRole('button', { name: 'Save design' })).toBeDisabled();
  });

  it('confirms before closing when there are unsaved changes', async () => {
    const onClose = vi.fn();
    render(
      <WidgetDesignerDialog widgetName="W" config={baseConfig()} onClose={onClose} onSave={vi.fn()} />,
    );

    fireEvent.click(screen.getByRole('radio', { name: /Midnight/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Close designer' }));
    // Not closed yet — confirmation required.
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Close without saving' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('surfaces a save error without closing', async () => {
    const onSave = vi.fn().mockRejectedValue(new Error('RLS denied'));
    render(
      <WidgetDesignerDialog widgetName="W" config={baseConfig()} onClose={vi.fn()} onSave={onSave} />,
    );

    fireEvent.click(screen.getByRole('radio', { name: /Midnight/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Save design' }));
    expect(await screen.findByText('RLS denied')).toBeInTheDocument();
  });

  it('syncs Designer token edits into the code editor (Design -> Code)', () => {
    render(
      <WidgetDesignerDialog widgetName="W" config={baseConfig()} onClose={vi.fn()} onSave={vi.fn()} />,
    );

    // Edit the accent colour in the Colors tab.
    fireEvent.click(screen.getByRole('tab', { name: 'Colors' }));
    fireEvent.change(screen.getByLabelText('Accent'), { target: { value: '#abcdef' } });

    // Switch to the Code editor (mocked Monaco) and assert the token is present.
    fireEvent.click(screen.getByRole('button', { name: 'Code editor' }));
    const code = screen.getByLabelText('code editor') as HTMLTextAreaElement;
    expect(code.value).toContain('--aw-accent: #abcdef;');
  });
});
