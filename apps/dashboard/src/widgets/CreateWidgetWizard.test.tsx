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
  it('walks type -> name -> appearance -> create -> embed', async () => {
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

    // Step 3: appearance — default theme now, full design afterward in the Design tab.
    expect(screen.getByText('Customize appearance')).toBeInTheDocument();
    expect(screen.getByText(/open the Design\s+tab to customize/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Create widget' }));

    // Persisted with the collected input.
    await waitFor(() =>
      expect(onCreate).toHaveBeenCalledWith({
        name: 'Product updates',
        type: 'announcement',
      }),
    );

    // Step 4: embed code plus factual verification state, install guidance, and next steps.
    expect(await screen.findByText('Embed your widget')).toBeInTheDocument();
    const embed = screen.getByLabelText('Embed code') as HTMLTextAreaElement;
    expect(embed.value).toContain('new-widget-id');
    expect(screen.getByText('Embed serve not verified yet')).toBeInTheDocument();
    expect(screen.getByText('WordPress:')).toBeInTheDocument();
    expect(screen.getByText('Webflow:')).toBeInTheDocument();
    expect(screen.getByText('Squarespace:')).toBeInTheDocument();
    expect(screen.getByText('Plain HTML:')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Publish your first announcement' })).toHaveAttribute(
      'href',
      '/content?create=1',
    );
    expect(screen.getByRole('link', { name: 'Open setup checklist' })).toHaveAttribute(
      'href',
      '/overview',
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
