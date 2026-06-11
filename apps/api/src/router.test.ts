import { describe, expect, it } from 'vitest';
import { resolveRoute } from './router.js';

describe('api router', () => {
  it('resolves billing routes by method + path', () => {
    expect(resolveRoute('GET', '/billing/status').kind).toBe('billing_status');
    expect(resolveRoute('POST', '/billing/subscription').kind).toBe('billing_subscription');
    expect(resolveRoute('POST', '/billing/payg').kind).toBe('billing_payg');
    expect(resolveRoute('GET', '/health').kind).toBe('health');
  });

  it('treats OPTIONS as preflight', () => {
    expect(resolveRoute('OPTIONS', '/billing/status').kind).toBe('preflight');
  });

  it('rejects wrong methods and unknown paths', () => {
    expect(resolveRoute('POST', '/billing/status').kind).toBe('not_found');
    expect(resolveRoute('GET', '/billing/payg').kind).toBe('not_found');
    expect(resolveRoute('GET', '/nope').kind).toBe('not_found');
  });
});
