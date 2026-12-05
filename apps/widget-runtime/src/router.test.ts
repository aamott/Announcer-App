import { describe, expect, it } from 'vitest';
import { resolveRoute } from './router.js';
import { restrictedPayload } from './responses.js';

describe('runtime router', () => {
  it('routes widget payload requests', () => {
    expect(resolveRoute('GET', '/widget/abc-123')).toEqual({ kind: 'widget', widgetId: 'abc-123' });
  });

  it('routes embed script requests', () => {
    expect(resolveRoute('GET', '/embed/abc-123.js')).toEqual({
      kind: 'embed',
      widgetId: 'abc-123',
    });
  });

  it('treats OPTIONS as preflight', () => {
    expect(resolveRoute('OPTIONS', '/widget/abc').kind).toBe('preflight');
  });

  it('falls back to not_found', () => {
    expect(resolveRoute('GET', '/nope').kind).toBe('not_found');
    expect(resolveRoute('POST', '/widget/abc').kind).toBe('not_found');
  });
});

describe('restricted payload', () => {
  it('disappears by default and preserves owner-approved public copy', () => {
    const p = restrictedPayload('w1', null);
    expect(p.restricted).toBe(true);
    expect(p.message).toBeNull();
    expect(restrictedPayload('w1', '  Please try again later.  ').message).toBe(
      'Please try again later.',
    );
  });
});
