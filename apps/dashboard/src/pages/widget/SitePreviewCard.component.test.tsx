/**
 * Component-level contract for the live-site preview rail. The pure document
 * selection/rendering edge cases live in SitePreviewCard.test.ts; this test
 * pins the security-relevant iframe boundary and the truthful restricted
 * indicator without depending on incidental card layout.
 */
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { Widget } from '@announceit/types';
import { SitePreviewCard } from './SitePreviewCard.js';

function makeWidget(overrides: Partial<Widget> = {}): Widget {
  return {
    id: 'w1',
    ownerId: 'owner-1',
    type: 'announcement',
    name: 'Homepage bar',
    config: {
      themeId: 'default',
      tokens: {},
      customCss: null,
      maxItems: null,
      restrictedMessage: '<strong>Back soon</strong>',
    },
    status: 'active',
    deletedAt: null,
    firstServedAt: '2026-03-01T00:00:00Z',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-02T00:00:00Z',
    ...overrides,
  };
}

describe('SitePreviewCard restricted rendering', () => {
  it('shows paused state and puts escaped owner copy in a sandboxed iframe', () => {
    render(
      <MemoryRouter>
        <SitePreviewCard widget={makeWidget()} announcements={[]} canDesign restricted />
      </MemoryRouter>,
    );

    expect(screen.getByText(/paused/i)).toBeInTheDocument();
    const frame = screen.getByTitle('Preview of the live widget embed');
    expect(frame).toHaveAttribute('sandbox', '');
    expect(frame.getAttribute('srcdoc')).toContain('&lt;strong&gt;Back soon&lt;/strong&gt;');
    expect(frame.getAttribute('srcdoc')).not.toContain('<strong>Back soon</strong>');
  });
});
