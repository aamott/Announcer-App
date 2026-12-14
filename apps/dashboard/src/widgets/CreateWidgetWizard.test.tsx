import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { Widget } from '@announceit/types';
import { CreateWidgetWizard } from './CreateWidgetWizard.js';

const createdWidget: Widget = {
  id: 'new-widget-id',
  ownerId: 'u1',
  type: 'announcement',
  name: 'Product updates',
  config: { themeId: 'default', tokens: {}, customCss: null, maxItems: null },
  status: 'active',
  deletedAt: null,
  firstServedAt: null,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
};

function setup(overrides: Partial<React.ComponentProps<typeof CreateWidgetWizard>> = {}) {
  const onCreate = vi.fn(async () => createdWidget);
  const onClose = vi.fn();
  render(
    <MemoryRouter>
      <CreateWidgetWizard
        isOpen
        onClose={onClose}
        onCreate={onCreate}
        canCreate
        capMessage="capped"
        {...overrides}
      />
    </MemoryRouter>,
  );
  return { onCreate, onClose };
}

describe('CreateWidgetWizard', () => {
  it('walks type -> name -> appearance -> create -> guided setup handoff', async () => {
    const { onCreate } = setup();

    // Step 1: type (Announcement preselected).
    expect(screen.getByText('Choose a widget type')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));

    // Step 2: name.
    expect(screen.getByText('Name your widget')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Widget name'), {
      target: { value: 'Product updates' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));

    // Step 3: appearance — default theme now, full design afterward in the routed designer.
    expect(screen.getByText('Customize appearance')).toBeInTheDocument();
    expect(screen.getByText(/use Customize to\s+open the designer/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Create widget' }));

    // Persisted with the collected input.
    await waitFor(() =>
      expect(onCreate).toHaveBeenCalledWith({
        name: 'Product updates',
        type: 'announcement',
      }),
    );

    // Step 4: no fragmented embed checklist — creation hands off to focus mode.
    expect(await screen.findByText('Set up your widget')).toBeInTheDocument();
    expect(screen.queryByLabelText('Embed code')).not.toBeInTheDocument();
    expect(screen.queryByText('Embed serve not verified yet')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Start guided setup' })).toHaveAttribute(
      'href',
      '/widgets/new-widget-id/setup',
    );
    expect(screen.getByText(/resumes where you stopped/)).toBeInTheDocument();
  });

  it('offers Callout and sends its success action to the widget content surface', async () => {
    const callout = { ...createdWidget, type: 'callout' as const };
    setup({ onCreate: vi.fn(async () => callout) });
    expect(screen.getByRole('radio', { name: /Callout/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: /Callout/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.change(screen.getByLabelText('Widget name'), {
      target: { value: 'Homepage message' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.click(screen.getByRole('button', { name: 'Create widget' }));
    expect(await screen.findByRole('link', { name: 'Add Callout content' })).toHaveAttribute(
      'href',
      '/widgets/new-widget-id',
    );
  });

  it.each([
    ['blog', 'Blog'],
    ['faq', 'FAQ'],
  ] as const)('offers %s and routes to its content surface', async (type, label) => {
    const feedWidget = { ...createdWidget, type };
    setup({ onCreate: vi.fn(async () => feedWidget) });
    fireEvent.click(screen.getByRole('radio', { name: new RegExp(label) }));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.change(screen.getByLabelText('Widget name'), {
      target: { value: `${label} widget` },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.click(screen.getByRole('button', { name: 'Create widget' }));
    expect(await screen.findByRole('link', { name: `Add ${label} content` })).toHaveAttribute(
      'href',
      '/widgets/new-widget-id',
    );
  });

  it('requires a non-empty name before advancing', () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: 'Next' })); // to step 2
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Widget name'), { target: { value: '  ' } });
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Widget name'), { target: { value: 'Valid' } });
    expect(screen.getByRole('button', { name: 'Next' })).toBeEnabled();
  });

  it('blocks creation when at the tier cap', () => {
    setup({ canCreate: false, capMessage: 'You have reached your limit.' });
    expect(screen.getByText('You have reached your limit.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
  });
});
