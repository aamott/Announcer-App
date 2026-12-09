import { describe, expect, it } from 'vitest';
import type { Capability, Role } from '@announceit/types';
import { ROLES, CAPABILITIES } from '@announceit/types';
import {
  ROLE_PRESENTATION,
  can,
  canAddCollaborator,
  canCreateWidget,
  capabilitiesFor,
  evaluateOwnershipTransfer,
  rolePresentationLabel,
} from './index.js';

describe('can() role x capability matrix', () => {
  it('viewer is read-only', () => {
    const allowed: Capability[] = ['widget.view', 'analytics.view', 'announcement.view'];
    for (const cap of CAPABILITIES) {
      expect(can('viewer', cap)).toBe(allowed.includes(cap));
    }
  });

  it('announcement_manager can manage announcements but not config/billing', () => {
    expect(can('announcement_manager', 'announcement.create')).toBe(true);
    expect(can('announcement_manager', 'announcement.delete')).toBe(true);
    expect(can('announcement_manager', 'widget.config.edit')).toBe(false);
    expect(can('announcement_manager', 'billing.manage')).toBe(false);
    expect(can('announcement_manager', 'ownership.transfer')).toBe(false);
  });

  it('editor can modify config/design but not billing or ownership', () => {
    expect(can('editor', 'widget.config.edit')).toBe(true);
    expect(can('editor', 'widget.design.edit')).toBe(true);
    expect(can('editor', 'announcement.edit')).toBe(true);
    expect(can('editor', 'billing.manage')).toBe(false);
    expect(can('editor', 'ownership.transfer')).toBe(false);
    expect(can('editor', 'collaborator.manage')).toBe(false);
  });

  it('owner can do everything', () => {
    for (const cap of CAPABILITIES) {
      expect(can('owner', cap)).toBe(true);
    }
  });

  it('capabilitiesFor returns a usable array per role', () => {
    for (const role of ROLES) {
      const caps = capabilitiesFor(role);
      expect(Array.isArray(caps)).toBe(true);
      caps.forEach((c) => expect(CAPABILITIES).toContain(c));
    }
  });
});

describe('evaluateOwnershipTransfer', () => {
  const nonOwners: Role[] = ['editor', 'announcement_manager', 'viewer'];

  it('rejects non-owners', () => {
    for (const role of nonOwners) {
      expect(evaluateOwnershipTransfer(role, false, true).allowed).toBe(false);
    }
  });

  it('requires confirmation', () => {
    expect(evaluateOwnershipTransfer('owner', false, false).allowed).toBe(false);
  });

  it('rejects transferring to the current owner', () => {
    expect(evaluateOwnershipTransfer('owner', true, true).allowed).toBe(false);
  });

  it('allows a confirmed transfer by the owner and demotes prior owner to editor', () => {
    const result = evaluateOwnershipTransfer('owner', false, true);
    expect(result.allowed).toBe(true);
    expect(result.previousOwnerNewRole).toBe('editor');
  });
});

describe('ROLE_PRESENTATION copy', () => {
  it('covers every role with a name, action-language label, and description', () => {
    for (const role of ROLES) {
      const copy = ROLE_PRESENTATION[role];
      expect(copy.name.length).toBeGreaterThan(0);
      expect(copy.label.length).toBeGreaterThan(0);
      expect(copy.description.length).toBeGreaterThan(0);
    }
    // Assignable roles lead with their capability sentence.
    for (const role of ['viewer', 'announcement_manager', 'editor'] as const) {
      expect(ROLE_PRESENTATION[role].description).toMatch(/^Can /);
    }
  });

  it('states exactly one exclusion for non-owner roles', () => {
    for (const role of ['viewer', 'announcement_manager', 'editor'] as const) {
      expect(ROLE_PRESENTATION[role].description).toMatch(/Cannot [a-z]/);
    }
  });

  it('warns about custom CSS only for roles with widget.design.edit but not ownership', () => {
    // The warning exists because widget.design.edit includes the designer's
    // custom-CSS power path; owner needs no warning (already full control).
    expect(ROLE_PRESENTATION.editor.warning).toMatch(/custom CSS/i);
    expect(can('editor', 'widget.design.edit')).toBe(true);
    expect(ROLE_PRESENTATION.announcement_manager.warning).toBeUndefined();
    expect(ROLE_PRESENTATION.viewer.warning).toBeUndefined();
    expect(ROLE_PRESENTATION.owner.warning).toBeUndefined();
  });

  it('exposes the action-language label helper', () => {
    expect(rolePresentationLabel('announcement_manager')).toBe('Can manage announcements');
  });
});

describe('collaborator + widget limits', () => {
  it('free allows 1 collaborator (owner excluded)', () => {
    expect(canAddCollaborator('free', 0)).toBe(true);
    expect(canAddCollaborator('free', 1)).toBe(false);
  });

  it('standard allows 5 collaborators', () => {
    expect(canAddCollaborator('standard', 4)).toBe(true);
    expect(canAddCollaborator('standard', 5)).toBe(false);
  });

  it('premium allows unlimited collaborators', () => {
    expect(canAddCollaborator('premium', 9999)).toBe(true);
  });

  it('enforces widget caps per tier', () => {
    expect(canCreateWidget('free', 1)).toBe(true);
    expect(canCreateWidget('free', 2)).toBe(false);
    expect(canCreateWidget('standard', 5)).toBe(false);
    expect(canCreateWidget('premium', 9)).toBe(true);
    expect(canCreateWidget('premium', 10)).toBe(false);
  });
});
