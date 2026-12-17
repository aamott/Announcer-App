import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import type { WidgetConfig } from '@announceit/types';
import { CodeTools } from './CodeTools.js';

const config: WidgetConfig = {
  themeId: 'default',
  tokens: {},
  customCss: null,
  maxItems: null,
  restrictedMessage: null,
};

const inactiveInspection = {
  active: false,
  part: undefined,
  onActiveChange: vi.fn(),
  onPartChange: vi.fn(),
};

describe('CodeTools', () => {
  it('shows current styles and provides contextual rule and token overrides', () => {
    const onEdit = vi.fn();
    const onEditToken = vi.fn();
    render(
      <CodeTools
        config={config}
        widgetType="announcement"
        onInsert={vi.fn()}
        onEdit={onEdit}
        onEditToken={onEditToken}
        panel="current"
        onPanelChange={vi.fn()}
        inspection={inactiveInspection}
      />,
    );
    expect(screen.getByLabelText('Resolved theme tokens')).toHaveTextContent('--aw-bg');
    expect(screen.getByLabelText('Built-in layout rules')).toHaveTextContent('.announceit-widget');
    fireEvent.click(screen.getByRole('button', { name: 'Edit override for Accent' }));
    expect(onEditToken).toHaveBeenCalledWith('accentColor', expect.any(String));
    fireEvent.click(screen.getByRole('button', { name: 'Edit override for .announceit-widget' }));
    expect(onEdit).toHaveBeenCalledWith('.announceit-widget', expect.stringContaining('{'));
  });

  it('explains the selected token and inserts its variable on request', () => {
    const onInsert = vi.fn();
    render(
      <CodeTools
        config={{ ...config, tokens: { accentColor: '#123456' } }}
        widgetType="announcement"
        onInsert={onInsert}
        onEdit={vi.fn()}
        onEditToken={vi.fn()}
        panel="overrides"
        onPanelChange={vi.fn()}
        inspection={inactiveInspection}
      />,
    );

    const insert = screen.getByRole('button', { name: 'Insert' });
    expect(insert).toBeDisabled();
    fireEvent.change(screen.getByRole('combobox', { name: 'Design token variables' }), {
      target: { value: '--aw-accent' },
    });
    expect(screen.getByText('Headings, links, and navigation accents.')).toBeVisible();
    expect(screen.getByLabelText('Resolved theme value')).toHaveTextContent('#123456');
    expect(onInsert).not.toHaveBeenCalled();
    fireEvent.click(insert);
    expect(onInsert).toHaveBeenCalledWith('var(--aw-accent)');
  });

  it('warns when custom selectors can affect the host page', () => {
    render(
      <CodeTools
        config={{ ...config, customCss: 'body { background: red; }' }}
        widgetType="announcement"
        onInsert={vi.fn()}
        onEdit={vi.fn()}
        onEditToken={vi.fn()}
        panel="overrides"
        onPanelChange={vi.fn()}
        inspection={inactiveInspection}
      />,
    );

    expect(screen.getByText(/can affect the host page/i)).toBeInTheDocument();
  });
});
