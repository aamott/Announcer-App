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

const LONG_NAME =
  'Main Website Announcements for the Downtown Summer Events Program and Emergency Weather Updates';

function baseConfig(): WidgetConfig {
  return { themeId: 'default', tokens: {}, customCss: null, customHtml: null, maxItems: null };
}

interface DialogOverrides {
  widgetName?: string;
  config?: WidgetConfig;
  onClose?: () => void;
  onSave?: ReturnType<typeof vi.fn>;
  onRename?: ReturnType<typeof vi.fn>;
}

/** Renders the dialog with sensible defaults; returns the (mock) callbacks. */
function renderDialog(overrides: DialogOverrides = {}) {
  const props = {
    widgetId: 'w1',
    widgetName: overrides.widgetName ?? 'Product updates',
    widgetType: 'announcement' as const,
    config: overrides.config ?? baseConfig(),
    onClose: overrides.onClose ?? vi.fn(),
    onSave: overrides.onSave ?? vi.fn().mockResolvedValue(undefined),
    onRename: overrides.onRename ?? vi.fn().mockResolvedValue(undefined),
  };
  render(<WidgetDesignerDialog {...props} />);
  return props;
}

/** Picks a theme on the Theme tab (Basics is the default tab now). */
function chooseTheme(name: RegExp) {
  fireEvent.click(screen.getByRole('tab', { name: 'Theme' }));
  fireEvent.click(screen.getByRole('radio', { name }));
}

describe('WidgetDesignerDialog', () => {
  it('renders an accessible modal labelled by its title', () => {
    renderDialog();
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByText(/Customize — Product updates/)).toBeInTheDocument();
  });

  it('opens on the Basics tab with the name field and read-only type', () => {
    renderDialog();
    expect((screen.getByLabelText('Widget name') as HTMLInputElement).value).toBe(
      'Product updates',
    );
    expect(screen.getByText('Widget type')).toBeInTheDocument();
    expect(screen.getByText('announcement')).toBeInTheDocument();
  });

  it('keeps Save/Discard disabled until there are changes, then saves the config', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    const { onRename } = renderDialog({ onSave });

    expect(screen.getByRole('button', { name: 'Save design' })).toBeDisabled();

    chooseTheme(/Midnight/);
    const save = screen.getByRole('button', { name: 'Save design' });
    expect(save).toBeEnabled();

    fireEvent.click(save);
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(onSave.mock.calls[0]![0]).toMatchObject({ themeId: 'midnight' });
    // Name unchanged → no rename call (minimal API).
    expect(onRename).not.toHaveBeenCalled();
    expect(await screen.findByText('Changes saved.')).toBeInTheDocument();
  });

  it('renames from the Basics tab and persists only the name', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    const onRename = vi.fn().mockResolvedValue(undefined);
    renderDialog({ onSave, onRename });

    fireEvent.change(screen.getByLabelText('Widget name'), { target: { value: 'Renamed widget' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save design' }));

    await waitFor(() => expect(onRename).toHaveBeenCalledWith('Renamed widget'));
    // Config unchanged → no config save.
    expect(onSave).not.toHaveBeenCalled();
    expect(await screen.findByText('Changes saved.')).toBeInTheDocument();
  });

  it('rejects a whitespace-only name and disables Save', () => {
    renderDialog();
    fireEvent.change(screen.getByLabelText('Widget name'), { target: { value: '   ' } });
    expect(screen.getByRole('alert')).toHaveTextContent('Widget name is required.');
    expect(screen.getByRole('button', { name: 'Save design' })).toBeDisabled();
  });

  it('accepts a very long name and keeps Save reachable', async () => {
    const onRename = vi.fn().mockResolvedValue(undefined);
    renderDialog({ onRename });

    fireEvent.change(screen.getByLabelText('Widget name'), { target: { value: LONG_NAME } });
    const save = screen.getByRole('button', { name: 'Save design' });
    expect(save).toBeEnabled();
    fireEvent.click(save);
    await waitFor(() => expect(onRename).toHaveBeenCalledWith(LONG_NAME));
  });

  it('persists both a renamed widget and a config change in one Save', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    const onRename = vi.fn().mockResolvedValue(undefined);
    renderDialog({ onSave, onRename });

    chooseTheme(/Midnight/);
    fireEvent.click(screen.getByRole('tab', { name: 'Basics' }));
    fireEvent.change(screen.getByLabelText('Widget name'), { target: { value: 'Both changed' } });

    fireEvent.click(screen.getByRole('button', { name: 'Save design' }));
    await waitFor(() => expect(onRename).toHaveBeenCalledWith('Both changed'));
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave.mock.calls[0]![0]).toMatchObject({ themeId: 'midnight' });
  });

  it('confirms before discarding unsaved changes and reverts both name and config', async () => {
    renderDialog();

    // Dirty the name (Basics) and the theme.
    fireEvent.change(screen.getByLabelText('Widget name'), { target: { value: 'Temp name' } });
    chooseTheme(/Midnight/);

    fireEvent.click(screen.getByRole('button', { name: 'Discard changes' }));
    fireEvent.click(screen.getByRole('button', { name: 'Yes, discard' }));

    expect((screen.getByRole('radio', { name: /Default/ }) as HTMLInputElement).checked).toBe(true);
    fireEvent.click(screen.getByRole('tab', { name: 'Basics' }));
    expect((screen.getByLabelText('Widget name') as HTMLInputElement).value).toBe('Product updates');
    expect(screen.getByRole('button', { name: 'Save design' })).toBeDisabled();
  });

  it('confirms before closing when there are unsaved changes', () => {
    const onClose = vi.fn();
    renderDialog({ onClose });

    chooseTheme(/Midnight/);
    fireEvent.click(screen.getByRole('button', { name: 'Close designer' }));
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Close without saving' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('surfaces a save error without closing', async () => {
    const onSave = vi.fn().mockRejectedValue(new Error('RLS denied'));
    renderDialog({ onSave });

    chooseTheme(/Midnight/);
    fireEvent.click(screen.getByRole('button', { name: 'Save design' }));
    expect(await screen.findByText('RLS denied')).toBeInTheDocument();
  });

  it('syncs Designer token edits into the code editor (Design -> Code)', () => {
    renderDialog();

    // Edit the accent colour in the Colors tab.
    fireEvent.click(screen.getByRole('tab', { name: 'Colors' }));
    fireEvent.change(screen.getByLabelText('Accent'), { target: { value: '#abcdef' } });

    // Switch to the Code editor (mocked Monaco) and assert the token is present.
    fireEvent.click(screen.getByRole('button', { name: 'Code editor' }));
    const code = screen.getByLabelText('code editor') as HTMLTextAreaElement;
    expect(code.value).toContain('--aw-accent: #abcdef;');
  });

  it('dirties the dialog when maxItems changes and persists on Save', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    renderDialog({ onSave });

    expect(screen.getByRole('button', { name: 'Save design' })).toBeDisabled();

    fireEvent.change(screen.getByLabelText(/max announcements/i), { target: { value: '3' } });
    const save = screen.getByRole('button', { name: 'Save design' });
    expect(save).toBeEnabled();

    fireEvent.click(save);
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(onSave.mock.calls[0]![0]).toMatchObject({ maxItems: 3 });
  });
});
