import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { Widget } from '@announceit/types';
import { CalloutSection } from './CalloutSection.js';

const { patch } = vi.hoisted(() => ({ patch: vi.fn() }));
vi.mock('../../api/client.js', () => ({ api: { patch } }));

const widget: Widget = {
  id: 'w1',
  ownerId: 'owner',
  type: 'callout',
  name: 'Callout',
  config: { themeId: 'default', tokens: {}, customCss: null, maxItems: null },
  status: 'active',
  deletedAt: null,
  firstServedAt: null,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
};

function show(options: { widget?: Widget; canEdit?: boolean; showSetup?: boolean } = {}) {
  const onSave = vi.fn();
  render(
    <MemoryRouter>
      <CalloutSection
        widget={options.widget ?? widget}
        canEdit={options.canEdit ?? true}
        showSetup={options.showSetup ?? false}
        onSave={onSave}
      />
    </MemoryRouter>,
  );
  return onSave;
}

beforeEach(() => {
  patch.mockReset();
});

describe('CalloutSection', () => {
  it('previews unsaved content and saves all fields through the callout endpoint', async () => {
    const content = {
      heading: 'Hello',
      body: 'Visit us soon',
      linkLabel: 'Learn more',
      linkUrl: 'https://example.com/',
    };
    const update = { config: { ...widget.config, callout: content }, updatedAt: '2026-02-01' };
    patch.mockResolvedValue(update);
    const onSave = show({ showSetup: true });
    expect(screen.getByRole('button', { name: 'Publish changes' })).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Heading'), { target: { value: content.heading } });
    fireEvent.change(screen.getByLabelText('Message'), { target: { value: content.body } });
    fireEvent.change(screen.getByLabelText('Link label (optional)'), {
      target: { value: content.linkLabel },
    });
    fireEvent.change(screen.getByLabelText('Link URL (optional)'), {
      target: { value: content.linkUrl },
    });
    expect(screen.getByTitle('Callout preview')).toHaveAttribute(
      'srcdoc',
      expect.stringContaining('Visit us soon'),
    );
    expect(screen.getByRole('link', { name: 'Set up your embed' })).toHaveAttribute(
      'href',
      '/widgets/w1/setup',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Publish changes' }));
    await waitFor(() => expect(onSave).toHaveBeenCalledWith({ ...widget, ...update }));
    expect(patch).toHaveBeenCalledWith('/widgets/w1/callout', content);
    expect(screen.getByText('Callout saved.')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Heading'), { target: { value: 'Changed again' } });
    expect(screen.queryByText('Callout saved.')).not.toBeInTheDocument();
  });

  it('rejects an incomplete link and clears the error when edited', async () => {
    show();
    fireEvent.change(screen.getByLabelText('Link label (optional)'), {
      target: { value: 'Learn more' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Publish changes' }));
    expect(await screen.findByText(/Enter both a link label/)).toBeInTheDocument();
    expect(patch).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Link URL (optional)'), {
      target: { value: 'https://example.com/' },
    });
    expect(screen.queryByText(/Enter both a link label/)).not.toBeInTheDocument();
  });

  it('shows a failed save and keeps the edits for retry', async () => {
    patch.mockRejectedValue(new Error('Save failed'));
    const onSave = show();
    fireEvent.change(screen.getByLabelText('Message'), { target: { value: 'Keep this text' } });
    fireEvent.click(screen.getByRole('button', { name: 'Publish changes' }));
    expect(await screen.findByText('Save failed')).toBeInTheDocument();
    expect(screen.getByLabelText('Message')).toHaveValue('Keep this text');
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Publish changes' })).toBeEnabled();
  });

  it('uses a save label for draft widgets and shows saved content read-only to viewers', () => {
    const draft = { ...widget, status: 'draft' as const };
    const { unmount } = render(
      <MemoryRouter>
        <CalloutSection widget={draft} canEdit showSetup={false} onSave={vi.fn()} />
      </MemoryRouter>,
    );
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();
    unmount();
    show({
      widget: {
        ...widget,
        config: {
          ...widget.config,
          callout: { heading: 'Saved', body: 'Read only', linkLabel: '', linkUrl: '' },
        },
      },
      canEdit: false,
    });
    expect(screen.queryByLabelText('Heading')).not.toBeInTheDocument();
    expect(screen.getByTitle('Callout preview')).toHaveAttribute(
      'srcdoc',
      expect.stringContaining('Read only'),
    );
  });
});
