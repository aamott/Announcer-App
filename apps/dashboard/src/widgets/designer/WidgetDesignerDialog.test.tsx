import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { Announcement, WidgetConfig } from '@announceit/types';
import type { AnnouncementsListState } from '../../content/useAnnouncements.js';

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

const contentMocks = vi.hoisted(() => ({
  useAnnouncements: vi.fn(),
}));

vi.mock('../../content/useAnnouncements.js', () => ({
  useAnnouncements: contentMocks.useAnnouncements,
  useAnnouncementActions: vi.fn(),
}));

const { WidgetDesignerDialog } = await import('./WidgetDesignerDialog.js');

const LONG_NAME =
  'Main Website Announcements for the Downtown Summer Events Program and Emergency Weather Updates';

function baseConfig(): WidgetConfig {
  return { themeId: 'default', tokens: {}, customCss: null, maxItems: null };
}

interface DialogOverrides {
  widgetName?: string;
  config?: WidgetConfig;
  onClose?: () => void;
  onSave?: ReturnType<typeof vi.fn>;
  onRename?: ReturnType<typeof vi.fn>;
}

function announcement(overrides: Partial<Announcement> = {}): Announcement {
  return {
    id: 'a1',
    widgetId: 'w1',
    title: 'Launch day',
    content: 'We shipped it.',
    published: true,
    startsAt: null,
    endsAt: null,
    sortOrder: 0,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

/** Installs a controllable result for the scoped content-loading hook. */
function mockAnnouncementState(overrides: Partial<AnnouncementsListState> = {}) {
  contentMocks.useAnnouncements.mockReturnValue({
    announcements: [],
    loading: false,
    error: null,
    reload: vi.fn(),
    ...overrides,
  } satisfies AnnouncementsListState);
}

beforeEach(() => {
  contentMocks.useAnnouncements.mockReset();
  mockAnnouncementState();
});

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

function previewSrcDoc(): string {
  return screen.getByTitle('Widget preview').getAttribute('srcdoc') ?? '';
}

describe('WidgetDesignerDialog', () => {
  it('renders an accessible modal labelled by its title', () => {
    renderDialog();
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByText(/Customize — Product updates/)).toBeInTheDocument();
  });

  it('previews real published announcements instead of the static sample', () => {
    mockAnnouncementState({
      announcements: [
        announcement({ title: 'Real launch', content: 'Published update' }),
        announcement({ id: 'a2', title: 'Second update', content: 'More news', sortOrder: 1 }),
      ],
    });
    renderDialog();

    const srcDoc = previewSrcDoc();
    expect(contentMocks.useAnnouncements).toHaveBeenCalledWith('w1');
    expect(srcDoc).toContain('Real launch');
    expect(srcDoc).toContain('Published update');
    expect(srcDoc).toContain('Second update');
    expect(srcDoc).toContain('data-announceit-state="content"');
    expect(srcDoc).not.toContain('New: scheduled exports');
  });

  it('excludes unpublished content and applies the edited maxItems cap in the preview', () => {
    mockAnnouncementState({
      announcements: [
        announcement({ title: 'Visible first' }),
        announcement({ id: 'draft', title: 'Draft secret', published: false, sortOrder: 1 }),
        announcement({ id: 'a2', title: 'Visible second', sortOrder: 2 }),
      ],
    });
    renderDialog({ config: { ...baseConfig(), maxItems: 1 } });

    const srcDoc = previewSrcDoc();
    expect(srcDoc).toContain('Visible first');
    expect(srcDoc).not.toContain('Draft secret');
    expect(srcDoc).not.toContain('Visible second');
  });

  it('updates the previewed feed immediately when maxItems is edited', () => {
    mockAnnouncementState({
      announcements: [
        announcement({ title: 'Visible first' }),
        announcement({ id: 'a2', title: 'Visible second', sortOrder: 1 }),
      ],
    });
    renderDialog();

    expect(previewSrcDoc()).toContain('Visible second');
    fireEvent.change(screen.getByLabelText(/max announcements/i), { target: { value: '1' } });
    expect(previewSrcDoc()).toContain('Visible first');
    expect(previewSrcDoc()).not.toContain('Visible second');
  });

  it('renders the shared empty state when the widget has no published announcements', () => {
    renderDialog();

    const srcDoc = previewSrcDoc();
    expect(srcDoc).toContain('data-announceit-state="empty"');
    expect(srcDoc).toContain('No published announcements yet.');
    expect(srcDoc).not.toContain('New: scheduled exports');
  });

  it('shows a clear loading state while announcements are loading', () => {
    mockAnnouncementState({ loading: true });
    renderDialog();

    expect(screen.getByText('Loading published announcements…')).toBeInTheDocument();
    expect(screen.queryByTitle('Widget preview')).not.toBeInTheDocument();
  });

  it('shows a preview error and retries content loading', () => {
    const reload = vi.fn();
    mockAnnouncementState({ error: 'permission denied', reload });
    renderDialog();

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Unable to load published announcements. permission denied',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Retry preview' }));
    expect(reload).toHaveBeenCalledTimes(1);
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
    expect((screen.getByLabelText('Widget name') as HTMLInputElement).value).toBe(
      'Product updates',
    );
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
