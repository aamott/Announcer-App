import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { AnnouncementEditor } from './AnnouncementEditor.js';

afterEach(() => vi.clearAllMocks());

describe('AnnouncementEditor', () => {
  it('requires both title and content before submitting', () => {
    const onSubmit = vi.fn();
    render(<AnnouncementEditor onSubmit={onSubmit} submitLabel="Save announcement" />);

    const submit = screen.getByRole('button', { name: 'Save announcement' });
    expect(submit).toBeDisabled();

    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Hello' } });
    expect(submit).toBeDisabled(); // content still empty

    fireEvent.change(screen.getByLabelText('Content'), { target: { value: 'World' } });
    expect(submit).toBeEnabled();
  });

  it('treats whitespace-only fields as empty', () => {
    render(<AnnouncementEditor onSubmit={vi.fn()} submitLabel="Save announcement" />);
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: '   ' } });
    fireEvent.change(screen.getByLabelText('Content'), { target: { value: '   ' } });
    expect(screen.getByRole('button', { name: 'Save announcement' })).toBeDisabled();
  });

  it('submits trimmed values with publish + ordering defaults', () => {
    const onSubmit = vi.fn();
    render(<AnnouncementEditor onSubmit={onSubmit} submitLabel="Save announcement" />);
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: '  Launch  ' } });
    fireEvent.change(screen.getByLabelText('Content'), { target: { value: '  Body  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save announcement' }));

    expect(onSubmit).toHaveBeenCalledWith({
      title: 'Launch',
      content: 'Body',
      published: true,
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
    fireEvent.change(screen.getByLabelText('Content'), { target: { value: 'C' } });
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
    expect((screen.getByLabelText('Content') as HTMLTextAreaElement).value).toBe('Body');
    expect((screen.getByLabelText('Sort order') as HTMLInputElement).value).toBe('3');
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
});
