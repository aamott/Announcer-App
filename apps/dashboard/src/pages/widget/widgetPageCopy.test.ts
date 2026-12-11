import { describe, expect, it } from 'vitest';
import { viewsSummary } from './widgetPageCopy.js';

describe('viewsSummary', () => {
  it('pluralizes the month-to-date view count', () => {
    expect(viewsSummary(0)).toBe('0 views this month');
    expect(viewsSummary(1)).toBe('1 view this month');
    expect(viewsSummary(1204)).toBe(`${(1204).toLocaleString()} views this month`);
  });
});
