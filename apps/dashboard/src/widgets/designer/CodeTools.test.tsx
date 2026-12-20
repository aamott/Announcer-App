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
    expect(
      screen.queryByRole('button', { name: 'Design token variables' }),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Edit override for Accent' }));
    expect(onEditToken).toHaveBeenCalledWith('accentColor', expect.any(String));
    fireEvent.click(screen.getByRole('button', { name: 'Edit override for .announceit-widget' }));
    expect(onEdit).toHaveBeenCalledWith('.announceit-widget', expect.stringContaining('{'));
  });

  it('lists design tokens with resolved values and inserts the variable on click', () => {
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

    fireEvent.click(screen.getByRole('button', { name: 'Design token variables' }));
    const item = screen.getByRole('menuitem', { name: /Accent/ });
    expect(item).toHaveTextContent('--aw-accent');
    expect(item).toHaveTextContent('#123456');
    expect(item).toHaveAttribute('title', 'Headings, links, and navigation accents.');
    expect(onInsert).not.toHaveBeenCalled();
    fireEvent.click(item);
    expect(onInsert).toHaveBeenCalledWith('var(--aw-accent)');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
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
