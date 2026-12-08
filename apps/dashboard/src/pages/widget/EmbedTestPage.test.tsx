import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { EmbedTestPage } from './EmbedTestPage.js';

function renderPage(widgetId = 'w1') {
  return render(
    <MemoryRouter initialEntries={[`/dev/embed-test/${widgetId}`]}>
      <Routes>
        <Route path="/dev/embed-test/:widgetId" element={<EmbedTestPage />} />
        <Route path="/widgets/:widgetId/setup" element={<div data-testid="setup-route" />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.stubEnv('VITE_WIDGET_RUNTIME_URL', 'http://127.0.0.1:8788');
  document.head.replaceChildren();
  document.body.replaceChildren();
});

describe('EmbedTestPage', () => {
  it('renders the real mount and injects the runtime loader for the widget', () => {
    renderPage();

    expect(screen.getByRole('heading', { name: 'Local embed test' })).toBeInTheDocument();
    expect(document.querySelector('[data-announceit="w1"]')).toBeInTheDocument();
    expect(document.querySelector('script')).toHaveAttribute(
      'src',
      'http://127.0.0.1:8788/embed/w1.js',
    );
    expect(
      screen.getByText(/still test the snippet on the real published site/i),
    ).toBeInTheDocument();
  });

  it('removes the injected loader when the page unmounts', () => {
    const view = renderPage();
    expect(document.querySelector('script')).not.toBeNull();

    view.unmount();
    expect(document.querySelector('script')).toBeNull();
  });
});
