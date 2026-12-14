import { describe, expect, it } from 'vitest';
import { resolveRoute } from './router.js';

describe('api router', () => {
  it('resolves billing routes by method + path', () => {
    expect(resolveRoute('GET', '/billing/status').kind).toBe('billing_status');
    expect(resolveRoute('POST', '/billing/subscription').kind).toBe('billing_subscription');
    expect(resolveRoute('POST', '/billing/checkout').kind).toBe('billing_checkout');
    expect(resolveRoute('POST', '/billing/portal').kind).toBe('billing_portal');
    expect(resolveRoute('POST', '/billing/payg').kind).toBe('billing_payg');
    expect(resolveRoute('POST', '/billing/webhook').kind).toBe('billing_webhook');
    expect(resolveRoute('GET', '/billing/webhook').kind).toBe('not_found');
    expect(resolveRoute('GET', '/health').kind).toBe('health');
  });

  it('treats OPTIONS as preflight', () => {
    expect(resolveRoute('OPTIONS', '/billing/status').kind).toBe('preflight');
  });

  it('rejects wrong methods and unknown paths', () => {
    expect(resolveRoute('POST', '/billing/status').kind).toBe('not_found');
    expect(resolveRoute('GET', '/billing/payg').kind).toBe('not_found');
    expect(resolveRoute('GET', '/billing/checkout').kind).toBe('not_found');
    expect(resolveRoute('GET', '/billing/portal').kind).toBe('not_found');
    expect(resolveRoute('GET', '/nope').kind).toBe('not_found');
  });

  it('resolves collaboration routes with captured params', () => {
    expect(resolveRoute('GET', '/widgets/w1/collaborators')).toEqual({
      kind: 'collaborators_list',
      widgetId: 'w1',
    });
    expect(resolveRoute('POST', '/widgets/w1/collaborators')).toEqual({
      kind: 'collaborator_invite',
      widgetId: 'w1',
    });
    expect(resolveRoute('POST', '/widgets/w1/collaborators/accept')).toEqual({
      kind: 'collaborator_accept',
      widgetId: 'w1',
    });
    expect(resolveRoute('PATCH', '/widgets/w1/collaborators/u2')).toEqual({
      kind: 'collaborator_role',
      widgetId: 'w1',
      userId: 'u2',
    });
    expect(resolveRoute('DELETE', '/widgets/w1/collaborators/u2')).toEqual({
      kind: 'collaborator_remove',
      widgetId: 'w1',
      userId: 'u2',
    });
    expect(resolveRoute('POST', '/widgets/w1/ownership')).toEqual({
      kind: 'ownership_transfer',
      widgetId: 'w1',
    });
    expect(resolveRoute('GET', '/widgets/w1/membership')).toEqual({
      kind: 'widget_membership',
      widgetId: 'w1',
    });
    expect(resolveRoute('POST', '/widgets/w1/lifecycle')).toEqual({
      kind: 'widget_lifecycle',
      widgetId: 'w1',
    });
  });

  it('routes invitation review, response and owner link requests', () => {
    expect(resolveRoute('GET', '/invites/token')).toEqual({
      kind: 'invitation_review',
      token: 'token',
    });
    expect(resolveRoute('POST', '/invites/token/accept').kind).toBe('invitation_accept');
    expect(resolveRoute('POST', '/invites/token/decline').kind).toBe('invitation_decline');
    expect(resolveRoute('GET', '/widgets/w1/invitations/i1/link')).toEqual({
      kind: 'invitation_manage',
      widgetId: 'w1',
      invitationId: 'i1',
      action: 'link',
    });
  });

  it('rejects unknown widget sub-paths and wrong methods', () => {
    expect(resolveRoute('GET', '/widgets').kind).toBe('not_found');
    expect(resolveRoute('GET', '/widgets/w1/ownership').kind).toBe('ownership_review');
    expect(resolveRoute('POST', '/widgets/w1/ownership/respond').kind).toBe('ownership_respond');
    expect(resolveRoute('GET', '/widgets/w1/collaborators/accept').kind).toBe('not_found');
  });

  it('treats malformed percent-encoding as not_found rather than throwing', () => {
    // '%zz' is invalid percent-encoding: decodeURIComponent throws, and the
    // router must fail closed to not_found instead of crashing the worker.
    expect(resolveRoute('GET', '/widgets/%zz/collaborators').kind).toBe('not_found');
    expect(resolveRoute('POST', '/widgets/w1/collaborators/%E0%A4%A').kind).toBe('not_found');
    expect(resolveRoute('GET', '/%zz').kind).toBe('not_found');
  });

  it('resolves admin lookup route', () => {
    expect(resolveRoute('GET', '/admin/lookup')).toEqual({ kind: 'admin_lookup' });
  });

  it('rejects wrong methods for admin lookup', () => {
    expect(resolveRoute('POST', '/admin/lookup').kind).toBe('not_found');
    expect(resolveRoute('DELETE', '/admin/lookup').kind).toBe('not_found');
  });
});
