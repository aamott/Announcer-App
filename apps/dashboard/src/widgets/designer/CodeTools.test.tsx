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

describe('CodeTools', () => {
  it('inserts scoped selectors and design token variables at the editor cursor boundary', () => {
    const onInsert = vi.fn();
    render(<CodeTools config={config} widgetType="announcement" onInsert={onInsert} />);

    fireEvent.click(
      screen.getByRole('button', { name: '.announceit-widget .announceit-feed-item' }),
    );
    expect(onInsert).toHaveBeenCalledWith('.announceit-widget .announceit-feed-item {\n  \n}\n');

    fireEvent.click(screen.getByRole('button', { name: '--aw-accent' }));
    expect(onInsert).toHaveBeenCalledWith('var(--aw-accent)');
  });

  it('exposes compiled CSS and warns when custom selectors can affect the host page', () => {
    render(
      <CodeTools
        config={{ ...config, customCss: 'body { background: red; }' }}
        widgetType="announcement"
        onInsert={vi.fn()}
      />,
    );

    expect(screen.getByText(/can affect the host page/i)).toBeInTheDocument();
    expect(screen.getByText('View compiled CSS')).toBeInTheDocument();
    expect(screen.getByLabelText('Compiled CSS')).toHaveTextContent('--aw-bg');
    expect(screen.getByLabelText('Compiled CSS')).toHaveTextContent('body { background: red; }');
  });
});
