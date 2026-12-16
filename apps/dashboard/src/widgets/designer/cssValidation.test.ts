import { describe, expect, it } from 'vitest';
import { hostCssRiskSummary } from './cssValidation.js';

describe('hostCssRiskSummary', () => {
  it('warns for unscoped, universal, and document-root selectors without blocking', () => {
    const warning = hostCssRiskSummary(
      'body { margin: 0; } .promo { color: red; } * { box-sizing: border-box; }',
    );
    expect(warning).toContain('Custom CSS can affect the host page');
    expect(warning).toContain('body');
    expect(warning).toContain('.promo');
  });

  it('does not warn for selectors inside the widget namespace, including nested media rules', () => {
    expect(
      hostCssRiskSummary(
        '.announceit-widget .announceit-feed { gap: 4px; } @media (min-width: 600px) { .announceit-widget h3 { font-size: 20px; } }',
      ),
    ).toBeNull();
  });

  it('warns for host-affecting selectors nested inside conditional rules', () => {
    const warning = hostCssRiskSummary(
      '@media (min-width: 600px) { body { overflow: hidden; } .announceit-widget h3 { font-size: 20px; } }',
    );
    expect(warning).toContain('body');
  });

  it('returns null for empty or malformed input instead of breaking the editor', () => {
    expect(hostCssRiskSummary(null)).toBeNull();
    expect(hostCssRiskSummary('')).toBeNull();
    expect(hostCssRiskSummary('{{{')).toBeNull();
  });
});
