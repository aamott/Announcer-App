import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import {
  AnnouncementEditor as ScopedEditor,
  type AnnouncementEditorProps,
} from './AnnouncementEditor.js';
import { DRAFT_KEY_PREFIX } from './announcementDrafts.js';

beforeEach(() => window.localStorage.clear());
afterEach(() => vi.clearAllMocks());

function AnnouncementEditor(props: AnnouncementEditorProps) {
  return <ScopedEditor draftAccountId="account-1" initialWidgetId="w1" {...props} />;
}

/** Reads every stored announcement-draft key currently in localStorage. */
function draftKeys(): string[] {
  const keys: string[] = [];
  for (let i = 0; i < window.localStorage.length; i += 1) {
    const key = window.localStorage.key(i);
    if (key?.startsWith(DRAFT_KEY_PREFIX)) keys.push(key);
  }
  return keys;
}

function storedDraft(): { title: string; content: string } | null {
  const keys = draftKeys();
  if (keys.length === 0) return null;
  return JSON.parse(window.localStorage.getItem(keys[0] as string) as string);
}

describe('AnnouncementEditor', () => {
  it('requires both title and content before submitting', () => {
    const onSubmit = vi.fn();
    render(<AnnouncementEditor onSubmit={onSubmit} submitLabel="Save announcement" />);

    const submit = screen.getByRole('button', { name: 'Save announcement' });
    expect(submit).toBeDisabled();

    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Hello' } });
    expect(submit).toBeDisabled(); // content still empty

    fireEvent.change(screen.getByLabelText('Message'), { target: { value: 'World' } });
    expect(submit).toBeEnabled();
  });

  it('treats whitespace-only fields as empty', () => {
    render(<AnnouncementEditor onSubmit={vi.fn()} submitLabel="Save announcement" />);
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: '   ' } });
    fireEvent.change(screen.getByLabelText('Message'), { target: { value: '   ' } });
    expect(screen.getByRole('button', { name: 'Save announcement' })).toBeDisabled();
  });

  it('warns when public text exceeds the byte budget and keeps saved text intact', () => {
    const onSubmit = vi.fn();
    const content = 'é'.repeat(5000);
    render(<AnnouncementEditor onSubmit={onSubmit} />);
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Long message' } });
    fireEvent.change(screen.getByLabelText('Message'), { target: { value: content } });

    expect(screen.getByRole('status')).toHaveTextContent(/public widget will shorten this text/i);
    fireEvent.click(screen.getByRole('button', { name: 'Save announcement' }));
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Long message', content }),
    );
  });

  it('uses the selected feed’s editor and previews the full text before saving', () => {
    const onSubmit = vi.fn();
    render(
      <AnnouncementEditor
        onSubmit={onSubmit}
        widgetOptions={[
          { id: 'feed', name: 'Announcements' },
          { id: 'faq', name: 'Help', type: 'faq' },
        ]}
      />,
    );
    fireEvent.change(screen.getByLabelText('Widget'), { target: { value: 'faq' } });
    fireEvent.change(screen.getByLabelText('Question'), { target: { value: 'Where?' } });
    fireEvent.change(screen.getByLabelText('Answer'), { target: { value: 'Here.\nNext line.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Preview question' }));
    const frame = screen.getByTitle('Preview question');
    expect(frame.getAttribute('srcdoc')).toContain('<details class="announceit-entry" open>');
    expect(frame.getAttribute('srcdoc')).toContain('Here.\nNext line.');
    fireEvent.click(screen.getByRole('button', { name: 'Hide preview' }));
    expect(frame).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Save question' }));
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ widgetId: 'faq', title: 'Where?' }),
    );
  });

  it('blocks saving a post too large to serve in full', () => {
    const onSubmit = vi.fn();
    render(<AnnouncementEditor feedType="blog" onSubmit={onSubmit} />);
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Long post' } });
    fireEvent.change(screen.getByLabelText('Post'), { target: { value: 'é'.repeat(5000) } });
    expect(screen.getByRole('status')).toHaveTextContent(/full text fits in the widget/i);
    expect(screen.getByRole('button', { name: 'Save post' })).toBeDisabled();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('submits trimmed values with publish + ordering defaults', () => {
    const onSubmit = vi.fn();
    render(<AnnouncementEditor onSubmit={onSubmit} submitLabel="Save announcement" />);
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: '  Launch  ' } });
    fireEvent.change(screen.getByLabelText('Message'), { target: { value: '  Body  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save announcement' }));

    expect(onSubmit).toHaveBeenCalledWith({
      title: 'Launch',
      content: 'Body',
      published: true,
      startsAt: null,
      endsAt: null,
      sortOrder: 0,
    });
  });

  it('renders a widget picker and includes the chosen widget id', () => {
    const onSubmit = vi.fn();
    render(
      <AnnouncementEditor
        onSubmit={onSubmit}
        submitLabel="Publish"
        widgetOptions={[
          { id: 'w1', name: 'Product updates' },
          { id: 'w2', name: 'Release notes' },
        ]}
      />,
    );
    // First option is selected by default.
    fireEvent.change(screen.getByLabelText('Widget'), { target: { value: 'w2' } });
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'T' } });
    fireEvent.change(screen.getByLabelText('Message'), { target: { value: 'C' } });
    fireEvent.click(screen.getByRole('button', { name: 'Publish' }));

    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ widgetId: 'w2', title: 'T', content: 'C' }),
    );
  });

  it('hydrates fields from initial values in edit mode', () => {
    render(
      <AnnouncementEditor
        onSubmit={vi.fn()}
        submitLabel="Save changes"
        widgetLabel="Product updates"
        initial={{ title: 'Existing', content: 'Body', published: false, sortOrder: 3 }}
      />,
    );
    expect((screen.getByLabelText('Title') as HTMLInputElement).value).toBe('Existing');
    expect((screen.getByLabelText('Message') as HTMLTextAreaElement).value).toBe('Body');
    // Fixed-widget context is shown read-only (no picker).
    expect(screen.queryByLabelText('Widget')).not.toBeInTheDocument();
    expect(screen.getByText('Product updates')).toBeInTheDocument();
  });

  it('calls onCancel when provided', () => {
    const onCancel = vi.fn();
    render(<AnnouncementEditor onSubmit={vi.fn()} onCancel={onCancel} />);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  describe('scheduling validation', () => {
    it('preserves the exact schedule when editing only the title of an ended announcement', () => {
      const onSubmit = vi.fn();
      const startsAt = new Date(2025, 0, 2, 8, 30, 15).toISOString();
      const endsAt = new Date(2025, 0, 2, 12, 34, 56).toISOString();
      render(
        <AnnouncementEditor
          onSubmit={onSubmit}
          initial={{ title: 'Existing', content: 'Body', published: true, startsAt, endsAt }}
        />,
      );

      fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Revised' } });
      fireEvent.click(screen.getByRole('button', { name: 'Save announcement' }));

      expect(onSubmit).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Revised', published: true, startsAt, endsAt }),
      );
    });

    function fillRequiredFields() {
      fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Scheduled' } });
      fireEvent.change(screen.getByLabelText('Message'), { target: { value: 'Body' } });
    }

    it('requires a start when scheduled and an end date when automatic ending is chosen', () => {
      const onSubmit = vi.fn();
      render(<AnnouncementEditor onSubmit={onSubmit} submitLabel="Publish" />);
      fillRequiredFields();

      fireEvent.click(screen.getByRole('radio', { name: 'Schedule' }));
      expect(screen.getByText('Pick a start date and time.')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Publish' })).toBeDisabled();

      fireEvent.click(screen.getByRole('radio', { name: /Automatically on/ }));
      expect(screen.getByText('Pick an end date.')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Publish' })).toBeDisabled();
      expect(onSubmit).not.toHaveBeenCalled();
    });

    it('rejects an automatic end that is not after the start', () => {
      const onSubmit = vi.fn();
      render(<AnnouncementEditor onSubmit={onSubmit} submitLabel="Publish" />);
      fillRequiredFields();

      fireEvent.click(screen.getByRole('radio', { name: 'Schedule' }));
      fireEvent.change(screen.getByLabelText('Starts'), {
        target: { value: '2026-06-05T10:00' },
      });
      fireEvent.click(screen.getByRole('radio', { name: /Automatically on/ }));
      fireEvent.change(screen.getByLabelText('End date'), { target: { value: '2026-06-04' } });

      expect(screen.getByText('The end must be after the start.')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Publish' })).toBeDisabled();
      expect(onSubmit).not.toHaveBeenCalled();
    });

    it('submits a valid schedule as local-wall-time ISO instants', () => {
      const onSubmit = vi.fn();
      render(<AnnouncementEditor onSubmit={onSubmit} submitLabel="Publish" />);
      fillRequiredFields();

      fireEvent.click(screen.getByRole('radio', { name: 'Schedule' }));
      fireEvent.change(screen.getByLabelText('Starts'), {
        target: { value: '2026-06-05T10:00' },
      });
      fireEvent.click(screen.getByRole('radio', { name: /Automatically on/ }));
      fireEvent.change(screen.getByLabelText('End date'), { target: { value: '2026-06-06' } });
      fireEvent.click(screen.getByRole('button', { name: 'Publish' }));

      expect(onSubmit).toHaveBeenCalledWith(
        expect.objectContaining({
          published: true,
          startsAt: new Date(2026, 5, 5, 10, 0).toISOString(),
          endsAt: new Date(2026, 5, 7, 0, 0).toISOString(),
        }),
      );
    });
  });

  describe('local draft persistence', () => {
    it('retains the draft if an in-flight save fails after the editor unmounts', async () => {
      let finish!: (saved: boolean) => void;
      const pending = new Promise<boolean>((resolve) => {
        finish = resolve;
      });
      const view = render(<AnnouncementEditor onSubmit={() => pending} />);
      fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Unsaved title' } });
      fireEvent.change(screen.getByLabelText('Message'), { target: { value: 'Unsaved body' } });
      fireEvent.click(screen.getByRole('button', { name: 'Save announcement' }));
      view.unmount();
      await act(async () => finish(false));
      expect(storedDraft()).toMatchObject({ title: 'Unsaved title', content: 'Unsaved body' });
    });
    it('keeps fixed-widget drafts through renames and isolates widgets with matching names', () => {
      const first = render(
        <AnnouncementEditor onSubmit={vi.fn()} widgetLabel="Shared name" initialWidgetId="w1" />,
      );
      fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Widget one draft' } });
      first.unmount();
      const other = render(
        <AnnouncementEditor onSubmit={vi.fn()} widgetLabel="Shared name" initialWidgetId="w2" />,
      );
      expect(screen.getByLabelText('Title')).toHaveValue('');
      other.unmount();
      render(<AnnouncementEditor onSubmit={vi.fn()} widgetLabel="Renamed" initialWidgetId="w1" />);
      expect(screen.getByLabelText('Title')).toHaveValue('Widget one draft');
    });
    it('asks for review before saving a draft from an older version of an entry', () => {
      const initial = { title: 'Saved', content: 'Body', widgetId: 'w1' };
      const onSubmit = vi.fn();
      const first = render(
        <AnnouncementEditor
          announcementId="a1"
          initial={{ ...initial, revision: 'old' }}
          onSubmit={onSubmit}
        />,
      );
      fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Draft title' } });
      first.unmount();

      render(
        <AnnouncementEditor
          announcementId="a1"
          initial={{ ...initial, revision: 'new' }}
          onSubmit={onSubmit}
        />,
      );
      const save = screen.getByRole('button', { name: 'Save announcement' });
      expect(screen.getByLabelText('Title')).toHaveValue('Draft title');
      expect(save).toBeDisabled();
      fireEvent.click(screen.getByRole('button', { name: 'Use draft values' }));
      fireEvent.click(save);
      expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ title: 'Draft title' }));
    });
    it('restores a picker draft only for its own account', () => {
      const options = [{ id: 'w1', name: 'Announcements' }];
      const first = render(<AnnouncementEditor onSubmit={vi.fn()} widgetOptions={options} />);
      fireEvent.change(screen.getByLabelText('Title'), {
        target: { value: 'First account draft' },
      });
      first.unmount();

      const other = render(
        <AnnouncementEditor
          draftAccountId="account-2"
          onSubmit={vi.fn()}
          widgetOptions={options}
        />,
      );
      expect(screen.getByLabelText('Title')).toHaveValue('');
      other.unmount();

      render(<AnnouncementEditor onSubmit={vi.fn()} widgetOptions={options} />);
      expect(screen.getByLabelText('Title')).toHaveValue('First account draft');
    });
    it('persists field values to localStorage while typing', () => {
      render(<AnnouncementEditor onSubmit={vi.fn()} />);
      expect(draftKeys()).toHaveLength(0); // pristine form stores nothing

      fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Draft title' } });
      fireEvent.change(screen.getByLabelText('Message'), { target: { value: 'Draft body' } });

      const draft = storedDraft();
      expect(draft?.title).toBe('Draft title');
      expect(draft?.content).toBe('Draft body');
    });

    it('restores a stored draft on remount and announces it', () => {
      const first = render(<AnnouncementEditor onSubmit={vi.fn()} />);
      fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Draft title' } });
      fireEvent.change(screen.getByLabelText('Message'), { target: { value: 'Draft body' } });
      first.unmount(); // accidental close — no submit, no cancel

      render(<AnnouncementEditor onSubmit={vi.fn()} />);
      expect((screen.getByLabelText('Title') as HTMLInputElement).value).toBe('Draft title');
      expect((screen.getByLabelText('Message') as HTMLTextAreaElement).value).toBe('Draft body');
      expect(screen.getByText('Unsaved draft restored.')).toBeInTheDocument();
    });

    it('discards a restored draft explicitly', () => {
      const first = render(<AnnouncementEditor onSubmit={vi.fn()} />);
      fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Draft title' } });
      fireEvent.change(screen.getByLabelText('Message'), { target: { value: 'Draft body' } });
      first.unmount();

      render(<AnnouncementEditor onSubmit={vi.fn()} />);
      fireEvent.click(screen.getByRole('button', { name: 'Discard draft' }));

      expect((screen.getByLabelText('Title') as HTMLInputElement).value).toBe('');
      expect(screen.queryByText('Unsaved draft restored.')).not.toBeInTheDocument();
      expect(draftKeys()).toHaveLength(0);
    });

    it('clears the draft on submit (successful save unmounts the editor)', () => {
      render(<AnnouncementEditor onSubmit={vi.fn()} submitLabel="Publish" />);
      fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'T' } });
      fireEvent.change(screen.getByLabelText('Message'), { target: { value: 'C' } });
      expect(draftKeys()).toHaveLength(1);

      fireEvent.click(screen.getByRole('button', { name: 'Publish' }));
      expect(draftKeys()).toHaveLength(0);
    });

    it('re-persists the draft when the save fails', () => {
      const { rerender } = render(<AnnouncementEditor onSubmit={vi.fn()} submitLabel="Publish" />);
      fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'T' } });
      fireEvent.change(screen.getByLabelText('Message'), { target: { value: 'C' } });
      fireEvent.click(screen.getByRole('button', { name: 'Publish' }));
      expect(draftKeys()).toHaveLength(0); // optimistic clear

      // The mutation failed: the dialog stays open with an error, and the
      // still-visible values must not be lost to a later accidental close.
      rerender(
        <AnnouncementEditor onSubmit={vi.fn()} submitLabel="Publish" error="Network down" />,
      );
      expect(storedDraft()?.title).toBe('T');
    });

    it('clears the draft when the user manually reverts to the initial values', () => {
      render(
        <AnnouncementEditor
          onSubmit={vi.fn()}
          initial={{ title: 'Saved', content: 'Body', widgetId: 'w1' }}
        />,
      );
      fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Saved v2' } });
      expect(draftKeys()).toHaveLength(1);

      fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Saved' } });
      expect(draftKeys()).toHaveLength(0);
    });

    it('drops a stored draft that matches the initial values instead of restoring it', () => {
      // Seed the exact key the editor will derive for this edit target with a
      // draft identical to the initial values (e.g. left behind by a save the
      // optimistic clear never saw). It must be discarded, not "restored".
      const key = `${DRAFT_KEY_PREFIX}:account-1:edit:w1:a1`;
      window.localStorage.setItem(
        key,
        JSON.stringify({
          title: 'Saved',
          content: 'Body',
          published: true,
          sortOrder: 0,
          widgetId: 'w1',
          savedAt: Date.now(),
        }),
      );

      render(
        <AnnouncementEditor
          onSubmit={vi.fn()}
          announcementId="a1"
          initial={{ title: 'Saved', content: 'Body', widgetId: 'w1' }}
        />,
      );
      expect(screen.queryByText('Unsaved draft restored.')).not.toBeInTheDocument();
      expect(draftKeys()).toHaveLength(0);
    });

    it('keys edit drafts by announcement id, not initial content', () => {
      // Two announcements with IDENTICAL initial values on one widget must not
      // share a draft: editing one must never bleed into the other.
      const shared = { title: 'Same', content: 'Same body', widgetId: 'w1' };
      const first = render(
        <AnnouncementEditor onSubmit={vi.fn()} announcementId="a1" initial={shared} />,
      );
      fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Edited' } });
      first.unmount();

      render(<AnnouncementEditor onSubmit={vi.fn()} announcementId="a2" initial={shared} />);
      expect((screen.getByLabelText('Title') as HTMLInputElement).value).toBe('Same');
      expect(screen.queryByText('Unsaved draft restored.')).not.toBeInTheDocument();

      // …while reopening the SAME announcement does restore its draft.
      render(<AnnouncementEditor onSubmit={vi.fn()} announcementId="a1" initial={shared} />);
      const restored = screen
        .getAllByLabelText('Title')
        .map((input) => (input as HTMLInputElement).value);
      expect(restored).toContain('Edited');
    });
  });
});
