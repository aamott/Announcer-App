/**
 * Routed Widget Designer tests (plan:designer-route).
 *
 * These tests exercise the shell at the interaction-contract level: explicit
 * design-only save, dirty/discard/navigation protection, progressive controls,
 * preview context preference, read-only degradation, and Code-mode validation.
 * Data hooks and Monaco are controlled test seams; React Router remains real
 * through a data router because `useBlocker` is part of the production contract.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { webcrypto } from 'node:crypto';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import type { Announcement, WidgetConfig, WidgetType } from '@announceit/types';
import { createWidgetDesignPreview, previewJson } from '@announceit/widget-renderer/design-preview';
import type { WidgetDesignPatch } from './config.js';
import { composeCss, replaceManagedTokens } from './codeSync.js';
import * as localPreviewFiles from './downloadPreview.js';
import { withSession } from '../../test/session.js';
import type { AnnouncementsListState } from '../../content/useAnnouncements.js';

let announcementsState: AnnouncementsListState;
let reloadAnnouncements: () => void;
vi.mock('../../content/useAnnouncements.js', () => ({
  useAnnouncements: () => announcementsState,
}));

vi.mock('./monacoSetup.js', () => ({}));
vi.mock('monaco-editor', () => ({ MarkerSeverity: { Error: 8 } }));

type TestMarker = {
  severity: number;
  startLineNumber: number;
  startColumn: number;
  message: string;
};
let validateCss: ((markers: TestMarker[]) => void) | undefined;

vi.mock('@monaco-editor/react', () => ({
  default: ({
    value,
    onChange,
    onValidate,
  }: {
    readonly value: string;
    readonly onChange?: (value: string | undefined) => void;
    readonly onValidate?: (markers: TestMarker[]) => void;
  }) => {
    validateCss = onValidate;
    return (
      <textarea
        aria-label="CSS editor"
        value={value}
        onChange={(event) => onChange?.(event.target.value)}
      />
    );
  },
  useMonaco: () => null,
}));

const { WidgetDesigner } = await import('./WidgetDesigner.js');

const OWNER_ID = '00000000-0000-0000-0000-000000000001';

function makeConfig(overrides: Partial<WidgetConfig> = {}): WidgetConfig {
  return {
    themeId: 'default',
    tokens: {},
    customCss: null,
    maxItems: 7,
    restrictedMessage: 'Temporarily unavailable',
    ...overrides,
  };
}

function makeAnnouncement(id: string): Announcement {
  return {
    id,
    widgetId: 'w1',
    title: `Published ${id}`,
    content: `Body ${id}`,
    published: true,
    startsAt: null,
    endsAt: null,
    sortOrder: 0,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  };
}

function renderDesigner({
  canEdit = true,
  widgetId = 'w1',
  widgetType = 'announcement',
  onSave = vi.fn(async (patch: WidgetDesignPatch) => ({ ...makeConfig(), ...patch })),
  config = makeConfig(),
}: {
  readonly canEdit?: boolean;
  readonly widgetId?: string;
  readonly widgetType?: WidgetType;
  readonly onSave?: (patch: WidgetDesignPatch) => Promise<WidgetConfig>;
  readonly config?: WidgetConfig;
} = {}) {
  const router = createMemoryRouter(
    [
      {
        path: '/widgets/:widgetId/design',
        element: (
          <WidgetDesigner
            widgetId={widgetId}
            widgetName="Homepage bar"
            widgetType={widgetType}
            config={config}
            active
            canEdit={canEdit}
            onSave={onSave}
          />
        ),
      },
      { path: '/widgets/:widgetId', element: <div>widget management route</div> },
    ],
    { initialEntries: [`/widgets/${widgetId}/design`] },
  );
  render(withSession(<RouterProvider router={router} />));
  return { onSave, router };
}

function openDesignerOptions(): void {
  const trigger = screen.getByRole('button', { name: /More designer actions|Preview options/ });
  const options = document.getElementById(trigger.getAttribute('popovertarget') ?? '');
  if (!options) throw new Error('Missing designer options.');
  // JSDOM hides popovers by default but does not implement opening them.
  options.style.display = 'block';
}

function chooseMidnightTheme(): void {
  fireEvent.click(screen.getByRole('radio', { name: 'Midnight' }));
}

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  window.sessionStorage.clear();
  reloadAnnouncements = vi.fn();
  announcementsState = {
    announcements: [makeAnnouncement('a1'), makeAnnouncement('a2')],
    loading: false,
    error: null,
    reload: reloadAnnouncements,
  };
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
});

describe('routed WidgetDesigner shell', () => {
  it('reviews imported CSS before saving against the reviewed configuration', async () => {
    vi.stubGlobal('crypto', webcrypto);
    try {
      const id = 'd15ea5ed-0000-4000-a000-000000000001';
      const base = makeConfig({ tokens: { futureToken: 'keep me' } });
      const conflict = 'The widget changed elsewhere. Download a fresh preview.';
      const onSave = vi
        .fn(async (patch: WidgetDesignPatch) => ({ ...base, ...patch }))
        .mockRejectedValueOnce(new Error(conflict));
      renderDesigner({ widgetId: id, config: base, onSave });
      const preview = await createWidgetDesignPreview(id, 'announcement', base);
      const css = '.announceit-widget { color: purple; }';
      const edited = previewJson({ ...preview, config: { ...preview.config, customCss: css } });
      const file = Object.assign(new File([edited], 'announceit-design.json'), {
        text: async () => edited,
      });
      const input = document.querySelector('input[type="file"]');
      if (!input) throw new Error('Missing local design importer.');
      fireEvent.change(input, { target: { files: [file] } });
      expect(await screen.findByText(/review the imported CSS/i)).toBeVisible();
      expect(onSave).not.toHaveBeenCalled();
      fireEvent.click(screen.getByRole('button', { name: 'Save' }));
      expect(await screen.findByText(conflict)).toBeVisible();
      fireEvent.click(screen.getByRole('button', { name: 'Save' }));
      expect(onSave).toHaveBeenNthCalledWith(1, { customCss: css }, base);
      expect(onSave).toHaveBeenNthCalledWith(2, { customCss: css }, base);
      await screen.findByText(/live embed now uses this design/i);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('ignores an earlier import that finishes after a newer file', async () => {
    type Styles = Awaited<ReturnType<typeof localPreviewFiles.readLocalDesign>>;
    let finishFirst!: (styles: Styles) => void;
    const first = new Promise<Styles>((resolve) => {
      finishFirst = resolve;
    });
    const newer = '.announceit-widget { color: blue; }';
    const read = vi
      .spyOn(localPreviewFiles, 'readLocalDesign')
      .mockImplementationOnce(() => first)
      .mockResolvedValueOnce({ tokens: {}, customCss: newer });
    try {
      renderDesigner();
      const input = document.querySelector('input[type="file"]');
      if (!input) throw new Error('Missing local design importer.');
      fireEvent.change(input, { target: { files: [new File(['old'], 'old.json')] } });
      fireEvent.change(input, { target: { files: [new File(['new'], 'new.json')] } });
      await screen.findByText(/review the imported CSS/i);
      await act(async () =>
        finishFirst({ tokens: {}, customCss: '.announceit-widget { color: red; }' }),
      );
      expect(screen.getByTitle('Widget preview').getAttribute('srcdoc')).toContain(newer);
    } finally {
      read.mockRestore();
    }
  });

  it('renders labeled design controls, preview controls, and no Settings-owned inputs', async () => {
    renderDesigner();

    expect(await screen.findByRole('heading', { name: /customize/i })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Editor mode' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Theme' })).toBeInTheDocument();
    openDesignerOptions();
    expect(screen.getByRole('combobox', { name: 'Device width' })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Page background' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reload preview' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    expect(screen.getByRole('link', { name: 'Back to Homepage bar' })).toBeInTheDocument();
    expect(screen.getByTitle('Widget preview')).toHaveAttribute(
      'srcdoc',
      expect.stringContaining('Published a2'),
    );

    // Settings-owned behavior fields are deliberately absent; layout count is Designer-owned.
    expect(screen.queryByLabelText(/widget name/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/restricted message/i)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'widget Settings' })).toHaveAttribute(
      'href',
      '/widgets/w1/settings',
    );
  });

  it('applies the strip preset and its layout without replacing token or CSS edits', async () => {
    const { onSave } = renderDesigner({
      config: makeConfig({
        tokens: { textColor: '#123456' },
        customCss: '.announceit-widget { outline: 1px solid; }',
      }),
    });
    fireEvent.click(screen.getByRole('radio', { name: 'Announcement strip' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Layout' }));
    expect(screen.getByRole('radio', { name: /^One at a time/ })).toBeChecked();
    expect(screen.getByTitle('Widget preview').getAttribute('srcdoc')).toContain('#123456');
    expect(screen.getByTitle('Widget preview').getAttribute('srcdoc')).toContain('outline');
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSave).toHaveBeenCalledWith({ themeId: 'announcement-strip', layout: 'one-at-a-time' });
    await screen.findByText(/live embed now uses this design/i);
  });

  it('uses only the active preview sandbox to select a CSS part', async () => {
    renderDesigner();
    fireEvent.click(screen.getByRole('radio', { name: '</> Code' }));
    const help = screen.getByLabelText('CSS help').closest('details');
    if (!help) throw new Error('Missing CSS help.');
    help.open = true;
    fireEvent.click(screen.getByRole('button', { name: 'Inspect preview' }));

    const frame = screen.getByTitle<HTMLIFrameElement>('Widget preview');
    const message = (source: Window | null, part: string, origin = 'null') =>
      act(() => {
        window.dispatchEvent(
          new MessageEvent('message', {
            source,
            origin,
            data: { type: 'announceit:preview-inspection', part },
          }),
        );
      });
    message(window, 'heading');
    message(frame.contentWindow, 'heading', window.location.origin);
    message(frame.contentWindow, 'link');
    expect(screen.getByRole('combobox', { name: 'Widget part' })).toHaveValue('');
    message(frame.contentWindow, 'heading');
    expect(screen.getByRole('combobox', { name: 'Widget part' })).toHaveValue('heading');
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Edit heading CSS' }));
    const editor = await screen.findByLabelText<HTMLTextAreaElement>('CSS editor');
    expect(editor.value).toContain('.announceit-widget h3 {');
  });

  it('posts the inspected part highlight to the preview iframe when the dropdown changes', () => {
    renderDesigner();
    fireEvent.click(screen.getByRole('radio', { name: '</> Code' }));
    const help = screen.getByLabelText('CSS help').closest('details');
    if (!help) throw new Error('Missing CSS help.');
    help.open = true;
    fireEvent.click(screen.getByRole('button', { name: 'Inspect preview' }));

    const frame = screen.getByTitle<HTMLIFrameElement>('Widget preview');
    const postMessage = vi.spyOn(frame.contentWindow!, 'postMessage');
    const partSelect = screen.getByRole('combobox', { name: 'Widget part' });

    fireEvent.change(partSelect, { target: { value: 'heading' } });
    expect(postMessage).toHaveBeenLastCalledWith(
      { type: 'announceit:preview-inspection-highlight', part: 'heading' },
      '*',
    );
    fireEvent.change(partSelect, { target: { value: '' } });
    expect(postMessage).toHaveBeenLastCalledWith(
      { type: 'announceit:preview-inspection-highlight', part: null },
      '*',
    );
  });

  it('opens layout controls from the customization buttons and saves designer-owned counts', async () => {
    const onSave = vi.fn(async (patch: WidgetDesignPatch) => ({ ...makeConfig(), ...patch }));
    renderDesigner({ onSave, config: makeConfig({ maxItems: 7 }) });

    expect(screen.getByRole('radio', { name: 'Theme' })).toBeChecked();
    fireEvent.click(screen.getByRole('radio', { name: 'Layout' }));
    expect(screen.getByRole('radio', { name: /feed \/ list/i })).toBeChecked();
    expect(screen.queryByRole('radio', { name: /top bar/i })).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Include up to'), { target: { value: '4' } });
    fireEvent.click(screen.getByRole('radio', { name: /card row/i }));
    fireEvent.change(screen.getByLabelText('Visible at once'), { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(onSave).toHaveBeenCalledWith({
      layout: 'card-row',
      includeUpTo: 4,
      visibleAtOnce: 2,
    });
  });

  it('keeps auto-rotate advanced, opt-in, and layout-aware', async () => {
    const onSave = vi.fn(async (patch: WidgetDesignPatch) => ({ ...makeConfig(), ...patch }));
    renderDesigner({ onSave });

    fireEvent.click(screen.getByRole('radio', { name: 'Layout' }));
    expect(screen.queryByText('Advanced auto-rotate')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: /one at a time/i }));
    fireEvent.click(screen.getByLabelText(/automatically advance announcements/i));
    fireEvent.change(screen.getByLabelText('Seconds between advances'), { target: { value: '8' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ autoRotate: true, autoRotateSeconds: 8 }),
    );
  });

  it('exposes text and spacing settings independently for a Callout', async () => {
    renderDesigner({ widgetType: 'callout' });
    fireEvent.click(screen.getByRole('radio', { name: 'Layout' }));
    expect(screen.getByRole('heading', { name: 'Inline card' })).toBeVisible();
    expect(screen.queryByLabelText('Include up to')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('radio', { name: 'Text' }));
    expect(screen.getByRole('combobox', { name: 'Font family' })).toBeVisible();
    expect(screen.getByLabelText('Title size value')).toBeVisible();
    fireEvent.click(screen.getByRole('radio', { name: 'Spacing' }));
    expect(screen.queryByLabelText('Title size value')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Corner radius value')).toBeVisible();
  });

  it('shares CSS changes across Design and Code and keeps the selected visual controls', async () => {
    const { onSave } = renderDesigner();
    fireEvent.click(screen.getByRole('radio', { name: 'Colors' }));
    expect(screen.getByText('No custom CSS.')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Edit CSS' }));
    const before = '.announceit-widget { outline: 1px solid red; }\n\n';
    const after = '.announceit-widget h3 { font-weight: bold; }';
    const source = before + composeCss({ backgroundColor: '#112233' }, after);
    fireEvent.change(await screen.findByLabelText('CSS editor'), { target: { value: source } });

    fireEvent.click(screen.getByRole('radio', { name: 'Design' }));
    expect(screen.getByRole('radio', { name: 'Colors' })).toBeChecked();
    expect(screen.getByText('Custom CSS can override visual settings.')).toBeVisible();
    expect(screen.getByTitle('Widget preview').getAttribute('srcdoc')).toContain(after);
    const background = screen.getByRole('textbox', { name: /^background/i });
    expect(background).toHaveValue('#112233');
    fireEvent.change(background, { target: { value: '#123456' } });
    fireEvent.click(screen.getByRole('button', { name: 'Edit CSS' }));
    expect(await screen.findByLabelText('CSS editor')).toHaveValue(
      before + composeCss({ backgroundColor: '#123456' }, after),
    );
    fireEvent.click(screen.getByRole('radio', { name: 'Design' }));
    openDesignerOptions();
    fireEvent.click(screen.getByRole('button', { name: 'Preview without custom CSS' }));
    expect(screen.getByText('Previewing without custom CSS.')).toBeVisible();
    expect(screen.getByTitle('Widget preview').getAttribute('srcdoc')).not.toContain(after);
    expect(onSave).not.toHaveBeenCalled();
  });

  it('saves only the changed design field, even when saved Settings values need normalization', async () => {
    const onSave = vi.fn(async (patch: WidgetDesignPatch) => ({ ...makeConfig(), ...patch }));
    const config = makeConfig({ maxItems: 7.9, restrictedMessage: ' Temporarily unavailable ' });
    renderDesigner({ onSave, config });

    chooseMidnightTheme();
    expect(await screen.findByText('Unsaved changes')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(onSave).toHaveBeenCalledWith({ themeId: 'midnight' });
    expect(await screen.findByText(/live embed now uses this design/i)).toBeInTheDocument();
    expect(screen.queryByText('Unsaved changes')).not.toBeInTheDocument();
  });

  it('commits the server-authoritative merged config as the baseline for later saves', async () => {
    const onSave = vi.fn(async (patch: WidgetDesignPatch) => ({
      ...makeConfig(),
      ...patch,
      maxItems: 3,
      restrictedMessage: 'Changed in Settings',
    }));
    renderDesigner({ onSave });

    chooseMidnightTheme();
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText(/live embed now uses this design/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('radio', { name: 'Default' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(2));
    expect(onSave).toHaveBeenNthCalledWith(2, { themeId: 'default' });
  });

  it('coalesces Save and preserves exact CSS authored while it is pending', async () => {
    let finishSave!: (saved: WidgetConfig) => void;
    const pending = new Promise<WidgetConfig>((resolve) => {
      finishSave = resolve;
    });
    const onSave = vi
      .fn(async (patch: WidgetDesignPatch) => ({ ...makeConfig(), ...patch }))
      .mockImplementationOnce(() => pending);
    renderDesigner({ onSave });

    fireEvent.click(screen.getByRole('radio', { name: '</> Code' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Overrides' }));
    const editor = await screen.findByLabelText<HTMLTextAreaElement>('CSS editor');
    const firstCss = '.announceit-widget { color: red; }';
    fireEvent.change(editor, { target: { value: composeCss({}, firstCss) } });
    act(() => {
      fireEvent.keyDown(document, { key: 's', ctrlKey: true });
      fireEvent.keyDown(document, { key: 's', ctrlKey: true });
    });
    expect(onSave).toHaveBeenCalledExactlyOnceWith({ customCss: firstCss });

    const nextCss = '.announceit-widget { color: blue; }';
    const ownTokens = { accentColor: '#004488' };
    const serverTokens = { fontFamily: 'Georgia' };
    const mergedTokens = { ...serverTokens, ...ownTokens };
    const source = '  ' + composeCss(ownTokens, nextCss) + '\n';
    fireEvent.change(editor, { target: { value: source } });
    await act(async () =>
      finishSave({ ...makeConfig(), tokens: serverTokens, customCss: firstCss, maxItems: 3 }),
    );
    expect(editor.value).toBe(replaceManagedTokens(source, mergedTokens));
    expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();

    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSave).toHaveBeenNthCalledWith(2, { tokens: mergedTokens, customCss: nextCss });
    await screen.findByText(/live embed now uses this design/i);
  });

  it('Ctrl+S uses the same explicit save path', async () => {
    const onSave = vi.fn(async (patch: WidgetDesignPatch) => ({ ...makeConfig(), ...patch }));
    renderDesigner({ onSave });

    chooseMidnightTheme();
    fireEvent.keyDown(document, { key: 's', ctrlKey: true });

    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
  });

  it('confirms Discard and restores the saved theme without saving', async () => {
    const onSave = vi.fn(async (patch: WidgetDesignPatch) => ({ ...makeConfig(), ...patch }));
    renderDesigner({ onSave });

    chooseMidnightTheme();
    fireEvent.click(screen.getByRole('button', { name: 'Discard' }));
    expect(screen.getByText('Discard unsaved design changes?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Yes, discard' }));

    await waitFor(() => expect(screen.queryByText('Unsaved changes')).not.toBeInTheDocument());
    expect(screen.getByRole('radio', { name: 'Default' })).toBeChecked();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('blocks in-app navigation while dirty and can proceed after confirmation', async () => {
    renderDesigner();

    chooseMidnightTheme();
    fireEvent.click(screen.getByRole('link', { name: 'Back to Homepage bar' }));
    expect(await screen.findByText('Leave without saving?')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Keep editing' }));
    await waitFor(() =>
      expect(screen.queryByText('Leave without saving?')).not.toBeInTheDocument(),
    );
    expect(screen.getByRole('heading', { name: /customize/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('link', { name: 'Back to Homepage bar' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Leave without saving' }));
    expect(await screen.findByText('widget management route')).toBeInTheDocument();
  });

  it('uses a read-only variant for roles without widget.design.edit', async () => {
    renderDesigner({ canEdit: false });

    expect(await screen.findByText('Read-only')).toBeInTheDocument();
    expect(
      screen.getByText(/only the widget owner or an editor can change it/i),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Editor mode' })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Theme' })).not.toBeInTheDocument();
    openDesignerOptions();
    expect(screen.getByRole('combobox', { name: 'Page background' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Import CSS changes for review' })).toBeNull();
  });

  it('persists page context per user and exposes the custom color only for custom context', async () => {
    renderDesigner();

    openDesignerOptions();
    const background = screen.getByRole('combobox', { name: 'Page background' });
    fireEvent.change(background, { target: { value: 'dark' } });
    await waitFor(() => {
      expect(
        window.localStorage.getItem(`announceit.designer.preview-preferences:${OWNER_ID}`),
      ).toContain('"context":"dark"');
    });

    expect(screen.queryByLabelText('Custom page background color')).not.toBeInTheDocument();
    fireEvent.change(background, { target: { value: 'custom' } });
    const color = screen.getByLabelText('Custom page background color');
    fireEvent.change(color, { target: { value: '#123456' } });
    expect(screen.getByLabelText('Simulated customer page')).toHaveStyle({
      backgroundColor: '#123456',
    });
  });

  it('reloads the frame and underlying content from the options', async () => {
    renderDesigner();
    const frame = await screen.findByTitle('Widget preview');
    const originalSrcdoc = frame.getAttribute('srcdoc');

    openDesignerOptions();
    fireEvent.click(screen.getByRole('button', { name: 'Reload preview' }));
    expect(screen.getByTitle('Widget preview')).not.toBe(frame);

    expect(reloadAnnouncements).toHaveBeenCalledTimes(1);
    await waitFor(() => {
      expect(screen.getByTitle('Widget preview').getAttribute('srcdoc')).toBe(originalSrcdoc);
    });
  });

  it('uses the fixed compact mobile code composition and preserves editor state across keyboard resize', async () => {
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: query === '(max-width: 1023px)',
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
    const listeners = new Map<string, () => void>();
    const visualViewport = {
      height: 700,
      addEventListener: vi.fn((type: string, listener: () => void) =>
        listeners.set(type, listener),
      ),
      removeEventListener: vi.fn((type: string) => listeners.delete(type)),
    };
    Object.defineProperty(window, 'visualViewport', {
      configurable: true,
      writable: true,
      value: visualViewport,
    });

    renderDesigner();
    fireEvent.click(
      await screen.findByRole('button', { name: 'Design mode active, switch to Code mode' }),
    );
    expect(screen.getByLabelText('Resolved theme tokens')).toHaveTextContent('--aw-bg');
    expect(screen.queryByLabelText('CSS editor')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: 'Overrides' }));

    const editor = (await screen.findByLabelText('CSS editor')) as HTMLTextAreaElement;
    act(() =>
      validateCss?.([
        { severity: 8, startLineNumber: 3, startColumn: 2, message: 'Expected colon' },
      ]),
    );
    expect(screen.getByRole('button', { name: /expected colon/i })).toBeVisible();
    const frame = screen.getByTitle('Widget preview');
    const main = screen.getByRole('main', { name: 'Preview' });
    const root = screen.getByRole('banner').parentElement as HTMLElement;
    expect(root.style.height).toBe('700px');
    expect(frame).toBeInTheDocument();

    editor.focus();
    editor.setSelectionRange(3, 8);
    act(() => {
      visualViewport.height = 420;
      listeners.get('resize')?.();
    });

    await waitFor(() => expect(root.style.height).toBe('420px'));
    expect(main.lastElementChild).toHaveStyle({ height: '5px' });
    expect(screen.getByLabelText('CSS editor')).toBe(editor);
    expect(editor.selectionStart).toBe(3);
    expect(editor.selectionEnd).toBe(8);
    expect(screen.getByTitle('Widget preview')).toBe(frame);
    expect(screen.queryByRole('group', { name: 'CSS view' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /expected colon/i })).not.toBeInTheDocument();

    act(() => {
      visualViewport.height = 700;
      listeners.get('resize')?.();
    });
    await waitFor(() => expect(screen.getByRole('group', { name: 'CSS view' })).toBeVisible());
    expect(screen.getByLabelText('CSS editor')).toBe(editor);
    expect(editor.selectionStart).toBe(3);
  });

  it('shows a non-blocking invalid-CSS status and supports the CSS bisect preview', async () => {
    renderDesigner();

    fireEvent.click(await screen.findByRole('radio', { name: '</> Code' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Overrides' }));
    fireEvent.change(await screen.findByLabelText('CSS editor'), {
      target: { value: '.announceit-feed { display }' },
    });

    act(() =>
      validateCss?.([
        { severity: 8, startLineNumber: 1, startColumn: 20, message: 'Expected colon' },
      ]),
    );
    expect(
      screen.getByRole('button', { name: /line 1, column 20. expected colon/i }),
    ).toBeVisible();
    expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();
    expect(screen.getByTitle('Widget preview').getAttribute('srcdoc')).toContain(
      '.announceit-feed { display }',
    );

    openDesignerOptions();
    fireEvent.click(screen.getByRole('button', { name: 'Preview without custom CSS' }));
    await waitFor(() => {
      expect(screen.getByTitle('Widget preview').getAttribute('srcdoc')).not.toContain(
        '.announceit-feed { display }',
      );
    });
  });

  it('opens an existing override without appending a rule or making the design dirty', async () => {
    const saved = '.announceit-widget { color: red !important; }';
    renderDesigner({ config: makeConfig({ customCss: saved }) });
    fireEvent.click(await screen.findByRole('radio', { name: '</> Code' }));
    fireEvent.click(screen.getByRole('button', { name: 'Edit override for .announceit-widget' }));
    const editor = await screen.findByLabelText<HTMLTextAreaElement>('CSS editor');
    expect(editor.value.trimEnd().endsWith(saved)).toBe(true);
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();

    fireEvent.click(screen.getByRole('radio', { name: 'Styles' }));
    fireEvent.click(screen.getByRole('button', { name: 'Edit override for Accent' }));
    expect(editor.value).toContain('--aw-accent:');
    expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();
    const tokenOverride = editor.value;
    fireEvent.click(screen.getByRole('radio', { name: 'Styles' }));
    fireEvent.click(screen.getByRole('button', { name: 'Edit override for Accent' }));
    expect(editor.value).toBe(tokenOverride);
  });

  it('shows a real content error with retry instead of substituting sample content', async () => {
    announcementsState = {
      announcements: [],
      loading: false,
      error: 'network unavailable',
      reload: reloadAnnouncements,
    };
    renderDesigner();

    expect(await screen.findByText(/Unable to load published announcements/)).toBeInTheDocument();
    expect(screen.queryByText(/sample content/i)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retry preview' }));
    expect(reloadAnnouncements).toHaveBeenCalledTimes(1);
  });
});
