/**
 * Unit tests for the WP-09 collaboration handlers.
 *
 * The {@link CollaboratorStore} is an in-memory fake and email delivery uses
 * the real `@announceit/email` orchestrator wired to the package's test helpers
 * (`InMemoryNotificationStore` + `RecordingTransport`), so we assert both the
 * audit-log writes and the email triggers without a DB or network.
 */
import { describe, expect, it, vi } from 'vitest';
import type { Role, Tier } from '@announceit/types';
import { deliverReservedNotification } from '@announceit/email';
import { InMemoryNotificationStore, RecordingTransport } from '@announceit/email/testing';
import {
  CollaborationError,
  acceptInvite,
  changeCollaboratorRole,
  inviteCollaborator,
  listCollaborators,
  removeCollaborator,
  transferOwnership,
  type CollaborationDeps,
} from './collaborators.js';
import type { CollaboratorStore, UserRecord } from './collaboratorsStore.js';
import { PostgrestError, type InsertAuditLogInput } from './postgrest.js';
import { TOMBSTONE_CONFLICT_MESSAGE } from './tombstone.js';

const OWNER = '00000000-0000-4000-8000-000000000001';
const INVITEE = '00000000-0000-4000-8000-000000000002';
const WIDGET = '10000000-0000-4000-8000-000000000001';

/** Mutable in-test collaborator row (the public record type is readonly). */
interface MutableCollab {
  id: string;
  widgetId: string;
  userId: string;
  role: Role;
  accepted: boolean;
  invitedAt: string;
  acceptedAt: string | null;
}

/** Builds an in-memory store + handler deps with recording email transport. */
function setup(
  options: {
    tier?: Tier;
    collaborators?: MutableCollab[];
    deletedAt?: string | null;
    failFirst?: number;
  } = {},
) {
  const widget = {
    id: WIDGET,
    ownerId: OWNER as string,
    name: 'Product updates',
    deletedAt: options.deletedAt ?? null,
  };
  const users = new Map<string, UserRecord>([
    [OWNER, { id: OWNER, email: 'owner@example.com', displayName: 'Owner Olive' }],
    [INVITEE, { id: INVITEE, email: 'invitee@example.com', displayName: 'Invitee Ivan' }],
  ]);
  const usersByEmail = new Map<string, UserRecord>([...users.values()].map((u) => [u.email, u]));
  const collaborators: MutableCollab[] = [...(options.collaborators ?? [])];
  const audits: InsertAuditLogInput[] = [];
  const notifications = new InMemoryNotificationStore();
  const transport = new RecordingTransport({ failFirst: options.failFirst ?? 0 });
  const now = '2026-02-01T00:00:00.000Z';
  let seq = 0;

  function newMembership(userId: string, role: Role, accepted: boolean): MutableCollab {
    seq += 1;
    return {
      id: `c-${seq}`,
      widgetId: widget.id,
      userId,
      role,
      accepted,
      invitedAt: now,
      acceptedAt: accepted ? now : null,
    };
  }

  const store: CollaboratorStore = {
    async getWidget(id) {
      return id === widget.id ? { ...widget } : null;
    },
    async getUserByEmail(email) {
      return usersByEmail.get(email) ?? null;
    },
    async getUserById(id) {
      return users.get(id) ?? null;
    },
    async getUsersByIds(ids) {
      return ids.flatMap((id) => {
        const user = users.get(id);
        return user ? [user] : [];
      });
    },
    async getOwnerTier() {
      return options.tier ?? 'standard';
    },
    async listCollaborators(widgetId) {
      return collaborators.filter((c) => c.widgetId === widgetId).map((c) => ({ ...c }));
    },
    async getCollaborator(widgetId, userId) {
      const row = collaborators.find((c) => c.widgetId === widgetId && c.userId === userId);
      return row ? { ...row } : null;
    },
    async mutate(input, emails) {
      const { widgetId, actorUserId, userId } = input;
      const row = collaborators.find((c) => c.widgetId === widgetId && c.userId === userId);
      let audit: Pick<InsertAuditLogInput, 'action' | 'metadata'>;
      switch (input.action) {
        case 'invite':
          collaborators.push(newMembership(userId, input.role, false));
          audit = {
            action: 'widget.shared',
            metadata: {
              invitedUserId: userId,
              email: users.get(userId)?.email,
              role: input.role,
              accepted: false,
            },
          };
          break;
        case 'role':
          if (!row) throw new Error('not found');
          audit = {
            action: 'role.changed',
            metadata: { targetUserId: userId, from: row.role, to: input.role },
          };
          row.role = input.role;
          break;
        case 'remove':
          if (!row) throw new Error('not found');
          audit = {
            action: 'collaborator.removed',
            metadata: { targetUserId: userId, role: row.role },
          };
          collaborators.splice(collaborators.indexOf(row), 1);
          break;
        case 'accept':
          if (!row) throw new Error('not found');
          row.accepted = true;
          row.acceptedAt = now;
          audit = { action: 'collaborator.added', metadata: { role: row.role } };
          break;
        case 'transfer': {
          if (!row?.accepted) {
            throw new PostgrestError(
              'mutateCollaboration',
              400,
              JSON.stringify({
                code: 'P0001',
                message: 'ownership_transfer_target_not_accepted_collaborator',
              }),
            );
          }
          widget.ownerId = userId;
          collaborators.splice(collaborators.indexOf(row), 1);
          const prior = collaborators.find(
            (c) => c.widgetId === widgetId && c.userId === actorUserId,
          );
          if (prior) {
            prior.role = 'editor';
            prior.accepted = true;
            prior.acceptedAt ??= now;
          } else {
            collaborators.push(newMembership(actorUserId, 'editor', true));
          }
          audit = {
            action: 'ownership.transferred',
            metadata: {
              previousOwnerId: actorUserId,
              newOwnerId: userId,
              previousOwnerNewRole: 'editor',
            },
          };
          break;
        }
      }
      audits.push({ widgetId, actorUserId, ...audit });
      return Promise.all(emails.map(async (notice) => (await notifications.create(notice)).record));
    },
  };

  const deps: CollaborationDeps = {
    store,
    deliverEmail: (record) =>
      deliverReservedNotification({ store: notifications, transport }, record),
    dashboardUrl: 'http://localhost:5173',
  };

  return { deps, widget, collaborators, audits, transport, notifications };
}

/** Builds a collaborator row for seeding. */
function collab(userId: string, role: Role, accepted: boolean): MutableCollab {
  return {
    id: `seed-${userId}`,
    widgetId: WIDGET,
    userId,
    role,
    accepted,
    invitedAt: '2026-01-01T00:00:00.000Z',
    acceptedAt: accepted ? '2026-01-02T00:00:00.000Z' : null,
  };
}

describe('inviteCollaborator', () => {
  it('creates a pending invite, writes an audit log, and emails the invitee', async () => {
    const ctx = setup();
    const res = await inviteCollaborator(ctx.deps, OWNER, WIDGET, {
      email: 'invitee@example.com',
      role: 'editor',
    });

    // Pending until accepted.
    const created = ctx.collaborators.find((c) => c.userId === INVITEE);
    expect(created?.accepted).toBe(false);
    expect(created?.role).toBe('editor');

    // Response surfaces the owner row + the pending collaborator.
    expect(res.collaborators[0]?.isOwner).toBe(true);
    expect(res.collaboratorCount).toBe(1);

    // Immutable audit entry for the share.
    expect(ctx.audits).toContainEqual(
      expect.objectContaining({ action: 'widget.shared', actorUserId: OWNER }),
    );

    // Invitee was emailed (WP-14).
    expect(ctx.transport.sent).toHaveLength(1);
    expect(ctx.transport.sent[0]?.to).toBe('invitee@example.com');
    expect(ctx.transport.sent[0]?.subject).toMatch(/invited you to collaborate/i);
  });

  it('rejects non-owners (role gating)', async () => {
    const ctx = setup();
    await expect(
      inviteCollaborator(ctx.deps, INVITEE, WIDGET, { email: 'x@example.com', role: 'viewer' }),
    ).rejects.toMatchObject({ status: 403 });
    expect(ctx.transport.sent).toHaveLength(0);
  });

  it('blocks at the tier collaborator limit (owner excluded)', async () => {
    // Free tier allows exactly 1 collaborator; seed one so the next is blocked.
    const ctx = setup({ tier: 'free', collaborators: [collab('u-existing', 'viewer', true)] });
    await expect(
      inviteCollaborator(ctx.deps, OWNER, WIDGET, { email: 'invitee@example.com', role: 'viewer' }),
    ).rejects.toMatchObject({ status: 409 });
  });

  it('allows up to the limit and reports canInvite=false once full', async () => {
    const ctx = setup({ tier: 'free' });
    const res = await inviteCollaborator(ctx.deps, OWNER, WIDGET, {
      email: 'invitee@example.com',
      role: 'viewer',
    });
    expect(res.collaboratorCount).toBe(1);
    expect(res.collaboratorLimit).toBe(1);
    expect(res.canInvite).toBe(false);
  });

  it('maps a database tier_limit_exceeded insert rejection to the typed 409', async () => {
    // Simulates the enforce_collaborator_quota trigger backstop: the application
    // check passes (count below limit), but a concurrent invite won the race and
    // the database rejects the insert with the stable machine-matchable marker.
    const ctx = setup({ tier: 'standard' });
    ctx.deps.store.mutate = async () => {
      throw new PostgrestError(
        'mutate',
        400,
        '{"code":"P0001","details":null,"hint":null,' +
          '"message":"tier_limit_exceeded: standard plan allows at most 5 collaborators per widget"}',
      );
    };

    await expect(
      inviteCollaborator(ctx.deps, OWNER, WIDGET, { email: 'invitee@example.com', role: 'viewer' }),
    ).rejects.toMatchObject({
      status: 409,
      message:
        'You have reached the standard plan limit of 5 collaborators. ' +
        'Upgrade your plan to invite more.',
    });

    // A rejected insert must not audit a share or email the invitee.
    expect(ctx.collaborators).toHaveLength(0);
    expect(ctx.audits).toHaveLength(0);
    expect(ctx.transport.sent).toHaveLength(0);
  });

  it('maps a raced unique-constraint insert rejection to the duplicate-collaborator 409', async () => {
    // Simulates a concurrent invite winning the read-then-write race: the
    // application-level duplicate check passes, but the widget_collaborators
    // unique constraint rejects the insert (PostgREST HTTP 409, SQLSTATE 23505).
    const ctx = setup({ tier: 'standard' });
    ctx.deps.store.mutate = async () => {
      throw new PostgrestError(
        'mutate',
        409,
        '{"code":"23505","details":null,"hint":null,' +
          '"message":"duplicate key value violates unique constraint \\"widget_collaborators_widget_id_user_id_key\\""}',
      );
    };

    await expect(
      inviteCollaborator(ctx.deps, OWNER, WIDGET, { email: 'invitee@example.com', role: 'viewer' }),
    ).rejects.toMatchObject({
      status: 409,
      message: 'That user is already a collaborator or has a pending invite.',
    });

    // A rejected insert must not audit a share or email the invitee.
    expect(ctx.collaborators).toHaveLength(0);
    expect(ctx.audits).toHaveLength(0);
    expect(ctx.transport.sent).toHaveLength(0);
  });

  it('does not confuse a non-unique integrity conflict with the duplicate-invite race', async () => {
    // PostgREST can use HTTP 409 for other constraint failures (for example a
    // foreign-key violation after a concurrent delete). Only SQLSTATE 23505 is
    // the duplicate-collaborator conflict; anything else must rethrow.
    const ctx = setup({ tier: 'standard' });
    ctx.deps.store.mutate = async () => {
      throw new PostgrestError(
        'mutate',
        409,
        '{"code":"23503","message":"insert or update on table violates foreign key constraint",' +
          '"details":"conflicting input mentioned 23505"}',
      );
    };

    const failure = await inviteCollaborator(ctx.deps, OWNER, WIDGET, {
      email: 'invitee@example.com',
      role: 'viewer',
    }).catch((err: unknown) => err);
    expect(failure).toBeInstanceOf(PostgrestError);
    expect(failure).not.toBeInstanceOf(CollaborationError);
    expect(ctx.audits).toHaveLength(0);
  });

  it('rethrows non-quota insert failures without mapping them to 409', async () => {
    const ctx = setup({ tier: 'standard' });
    ctx.deps.store.mutate = async () => {
      throw new PostgrestError('mutate', 503, 'upstream unavailable');
    };

    const failure = await inviteCollaborator(ctx.deps, OWNER, WIDGET, {
      email: 'invitee@example.com',
      role: 'viewer',
    }).catch((err: unknown) => err);
    expect(failure).toBeInstanceOf(PostgrestError);
    expect(failure).not.toBeInstanceOf(CollaborationError);
    expect(ctx.audits).toHaveLength(0);
  });

  it('rejects an unknown email with 404', async () => {
    const ctx = setup();
    await expect(
      inviteCollaborator(ctx.deps, OWNER, WIDGET, { email: 'nobody@example.com', role: 'viewer' }),
    ).rejects.toMatchObject({ status: 404 });
  });

  it('rejects inviting an existing collaborator', async () => {
    const ctx = setup({ collaborators: [collab(INVITEE, 'viewer', true)] });
    await expect(
      inviteCollaborator(ctx.deps, OWNER, WIDGET, { email: 'invitee@example.com', role: 'editor' }),
    ).rejects.toMatchObject({ status: 409 });
  });
});

describe('changeCollaboratorRole', () => {
  it('returns a conflict when the membership changes before the transaction', async () => {
    const ctx = setup({ collaborators: [collab(INVITEE, 'viewer', true)] });
    vi.spyOn(ctx.deps.store, 'mutate').mockRejectedValueOnce(
      new PostgrestError('mutateCollaboration', 409, '{"message":"collaboration_state_changed"}'),
    );
    await expect(
      changeCollaboratorRole(ctx.deps, OWNER, WIDGET, INVITEE, 'editor'),
    ).rejects.toMatchObject({ status: 409, message: 'Sharing changed. Reload and try again.' });
    expect(ctx.transport.sent).toHaveLength(0);
  });

  it('updates the role and writes a role.changed audit log (owner only)', async () => {
    const ctx = setup({ collaborators: [collab(INVITEE, 'viewer', true)] });
    await changeCollaboratorRole(ctx.deps, OWNER, WIDGET, INVITEE, 'editor');

    expect(ctx.collaborators.find((c) => c.userId === INVITEE)?.role).toBe('editor');
    expect(ctx.audits).toContainEqual(
      expect.objectContaining({
        action: 'role.changed',
        metadata: expect.objectContaining({ to: 'editor' }),
      }),
    );
  });

  it('emails the affected active member with old→new role capability copy', async () => {
    const ctx = setup({ collaborators: [collab(INVITEE, 'viewer', true)] });
    await changeCollaboratorRole(ctx.deps, OWNER, WIDGET, INVITEE, 'editor');

    expect(ctx.transport.sent).toHaveLength(1);
    const message = ctx.transport.sent[0];
    expect(message?.to).toBe('invitee@example.com');
    expect(message?.subject).toMatch(/role on "Product updates" changed/i);
    expect(message?.text).toMatch(/from Viewer to Editor/);
    expect(message?.text).toContain('Cannot manage people or transfer ownership.');
    // The editor custom-CSS power-path warning is included for editor roles.
    expect(message?.text).toMatch(/custom CSS/i);

    // The transport and any retry share the committed notification's key.
    const row = ctx.notifications.all()[0];
    expect(row?.kind).toBe('collaboration.role_changed');
    expect(row?.userId).toBe(INVITEE);
    expect(message?.idempotencyKey).toBe(`notification/${row?.id}`);
  });

  it('does not email when re-roling a pending (not yet accepted) invite', async () => {
    const ctx = setup({ collaborators: [collab(INVITEE, 'viewer', false)] });
    await changeCollaboratorRole(ctx.deps, OWNER, WIDGET, INVITEE, 'editor');

    // The role change itself still applies and is audited.
    expect(ctx.collaborators.find((c) => c.userId === INVITEE)?.role).toBe('editor');
    expect(ctx.audits).toContainEqual(expect.objectContaining({ action: 'role.changed' }));
    expect(ctx.transport.sent).toHaveLength(0);
  });

  it('succeeds even when the email transport fails', async () => {
    const ctx = setup({ collaborators: [collab(INVITEE, 'viewer', true)], failFirst: 1 });

    const res = await changeCollaboratorRole(ctx.deps, OWNER, WIDGET, INVITEE, 'editor');

    expect(res.collaborators.length).toBeGreaterThan(0);
    expect(ctx.collaborators.find((c) => c.userId === INVITEE)?.role).toBe('editor');
    expect(ctx.audits).toContainEqual(expect.objectContaining({ action: 'role.changed' }));
    // The failure is persisted for retry, not thrown.
    expect(ctx.notifications.all()[0]?.status).toBe('failed');
  });

  it('rejects non-owners', async () => {
    const ctx = setup({ collaborators: [collab(INVITEE, 'viewer', true)] });
    await expect(
      changeCollaboratorRole(ctx.deps, INVITEE, WIDGET, INVITEE, 'editor'),
    ).rejects.toMatchObject({ status: 403 });
    expect(ctx.transport.sent).toHaveLength(0);
  });
});

describe('removeCollaborator', () => {
  it('removes the collaborator and writes a collaborator.removed audit log', async () => {
    const ctx = setup({ collaborators: [collab(INVITEE, 'viewer', true)] });
    await removeCollaborator(ctx.deps, OWNER, WIDGET, INVITEE);

    expect(ctx.collaborators.find((c) => c.userId === INVITEE)).toBeUndefined();
    expect(ctx.audits).toContainEqual(expect.objectContaining({ action: 'collaborator.removed' }));
  });

  it('emails the removed active member that their access ended', async () => {
    const ctx = setup({ collaborators: [collab(INVITEE, 'editor', true)] });
    await removeCollaborator(ctx.deps, OWNER, WIDGET, INVITEE);

    expect(ctx.transport.sent).toHaveLength(1);
    const message = ctx.transport.sent[0];
    expect(message?.to).toBe('invitee@example.com');
    expect(message?.subject).toMatch(/access to "Product updates" has ended/i);
    expect(message?.text).toContain('Owner Olive has removed you');
    expect(message?.text).toMatch(/no longer open or work with/i);

    const row = ctx.notifications.all()[0];
    expect(row?.kind).toBe('collaboration.collaborator_removed');
    expect(row?.userId).toBe(INVITEE);
    expect(row?.recipientEmail).toBe('invitee@example.com');
    expect(message?.idempotencyKey).toBe(`notification/${row?.id}`);
  });

  it('does not email when deleting a pending row (de-facto revoke)', async () => {
    const ctx = setup({ collaborators: [collab(INVITEE, 'editor', false)] });
    await removeCollaborator(ctx.deps, OWNER, WIDGET, INVITEE);

    // The row is removed and audited, but no "you've been removed" email:
    // the invitee never had access.
    expect(ctx.collaborators.find((c) => c.userId === INVITEE)).toBeUndefined();
    expect(ctx.audits).toContainEqual(expect.objectContaining({ action: 'collaborator.removed' }));
    expect(ctx.transport.sent).toHaveLength(0);
  });

  it('succeeds even when the email transport fails', async () => {
    const ctx = setup({ collaborators: [collab(INVITEE, 'viewer', true)], failFirst: 1 });

    await removeCollaborator(ctx.deps, OWNER, WIDGET, INVITEE);

    expect(ctx.collaborators.find((c) => c.userId === INVITEE)).toBeUndefined();
    expect(ctx.notifications.all()[0]?.status).toBe('failed');
  });
});

describe('acceptInvite', () => {
  it('activates the invite, audits collaborator.added, and emails the owner', async () => {
    const ctx = setup({ collaborators: [collab(INVITEE, 'editor', false)] });
    const res = await acceptInvite(ctx.deps, INVITEE, WIDGET);

    expect(res.accepted).toBe(true);
    expect(ctx.collaborators.find((c) => c.userId === INVITEE)?.accepted).toBe(true);
    expect(ctx.audits).toContainEqual(expect.objectContaining({ action: 'collaborator.added' }));

    expect(ctx.transport.sent).toHaveLength(1);
    expect(ctx.transport.sent[0]?.to).toBe('owner@example.com');
    expect(ctx.transport.sent[0]?.subject).toMatch(/accepted your AnnounceIt invitation/i);
  });

  it('rejects when there is no invite for the actor', async () => {
    const ctx = setup();
    await expect(acceptInvite(ctx.deps, INVITEE, WIDGET)).rejects.toMatchObject({ status: 404 });
  });
});

describe('transferOwnership', () => {
  it('delivers to the other recipient when recording one delivery failure also fails', async () => {
    const ctx = setup({ collaborators: [collab(INVITEE, 'editor', true)], failFirst: 1 });
    vi.spyOn(ctx.notifications, 'markFailed').mockRejectedValueOnce(new Error('database offline'));
    const logger = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      await transferOwnership(ctx.deps, OWNER, WIDGET, {
        newOwnerUserId: INVITEE,
        confirmed: true,
      });
      expect(ctx.notifications.all().map(({ status }) => status)).toEqual(['pending', 'sent']);
      expect(logger).toHaveBeenCalledWith(
        'collaboration.email.delivery_failed',
        expect.objectContaining({ notificationId: ctx.notifications.all()[0]?.id }),
      );
    } finally {
      logger.mockRestore();
    }
  });

  it('requires confirmation', async () => {
    const ctx = setup({ collaborators: [collab(INVITEE, 'editor', true)] });
    await expect(
      transferOwnership(ctx.deps, OWNER, WIDGET, { newOwnerUserId: INVITEE, confirmed: false }),
    ).rejects.toMatchObject({ status: 400 });
  });

  it('rejects truthy non-boolean confirmation values (untyped JSON at runtime)', async () => {
    // The request body is untyped JSON: a truthy string like "true" must not
    // satisfy the explicit-confirmation rule — only the exact boolean true.
    const ctx = setup({ collaborators: [collab(INVITEE, 'editor', true)] });
    await expect(
      transferOwnership(ctx.deps, OWNER, WIDGET, {
        newOwnerUserId: INVITEE,
        confirmed: 'true' as unknown as boolean,
      }),
    ).rejects.toMatchObject({ status: 400 });

    // No mutation, audit, or email side effects from the rejected transfer.
    expect(ctx.widget.ownerId).toBe(OWNER);
    expect(ctx.audits).toHaveLength(0);
    expect(ctx.transport.sent).toHaveLength(0);
  });

  it('rejects non-owners', async () => {
    const ctx = setup({ collaborators: [collab(INVITEE, 'editor', true)] });
    await expect(
      transferOwnership(ctx.deps, INVITEE, WIDGET, { newOwnerUserId: OWNER, confirmed: true }),
    ).rejects.toMatchObject({ status: 403 });
  });

  it('trims surrounding whitespace from the target user id before mutation', async () => {
    const ctx = setup({ collaborators: [collab(INVITEE, 'editor', true)] });
    await transferOwnership(ctx.deps, OWNER, WIDGET, {
      newOwnerUserId: `  ${INVITEE}\n`,
      confirmed: true,
    });

    expect(ctx.widget.ownerId).toBe(INVITEE);
    expect(ctx.audits[0]?.metadata).toMatchObject({ newOwnerId: INVITEE });
  });

  it('transfers ownership, demotes the prior owner to editor, and emails both parties', async () => {
    const ctx = setup({ collaborators: [collab(INVITEE, 'editor', true)] });
    const transferSpy = vi.spyOn(ctx.deps.store, 'mutate');
    const res = await transferOwnership(ctx.deps, OWNER, WIDGET, {
      newOwnerUserId: INVITEE,
      confirmed: true,
    });

    // The handler delegates the mutation invariant as one database-owned call;
    // it must not reintroduce separate owner/member/audit write steps.
    expect(transferSpy).toHaveBeenCalledExactlyOnceWith(
      {
        action: 'transfer',
        widgetId: WIDGET,
        actorUserId: OWNER,
        ownerId: OWNER,
        userId: INVITEE,
        confirmed: true,
      },
      [
        expect.objectContaining({ userId: INVITEE, kind: 'collaboration.ownership_transferred' }),
        expect.objectContaining({ userId: OWNER, kind: 'collaboration.ownership_transferred' }),
      ],
    );

    // Single owner: the invitee now owns the widget.
    expect(ctx.widget.ownerId).toBe(INVITEE);
    // The new owner no longer has a collaborator row (owner is owner_id only).
    expect(ctx.collaborators.find((c) => c.userId === INVITEE)).toBeUndefined();
    // The prior owner becomes an active editor collaborator.
    const priorOwnerRow = ctx.collaborators.find((c) => c.userId === OWNER);
    expect(priorOwnerRow?.role).toBe('editor');
    expect(priorOwnerRow?.accepted).toBe(true);

    // Audit log for the transfer.
    expect(ctx.audits).toContainEqual(
      expect.objectContaining({
        action: 'ownership.transferred',
        metadata: expect.objectContaining({ newOwnerId: INVITEE, previousOwnerNewRole: 'editor' }),
      }),
    );

    // Both parties emailed (new owner + prior owner).
    expect(ctx.transport.sent).toHaveLength(2);
    const recipients = ctx.transport.sent.map((m) => m.to).sort();
    expect(recipients).toEqual(['invitee@example.com', 'owner@example.com']);

    // Response reflects the new ownership.
    expect(res.collaborators[0]?.isOwner).toBe(true);
    expect(res.collaborators[0]?.userId).toBe(INVITEE);
  });

  it('maps the database recipient widget-quota rejection to a typed conflict without side effects', async () => {
    const ctx = setup({ collaborators: [collab(INVITEE, 'editor', true)] });
    vi.spyOn(ctx.deps.store, 'mutate').mockRejectedValueOnce(
      new PostgrestError(
        'mutate',
        400,
        JSON.stringify({ code: 'P0001', message: 'ownership_transfer_widget_quota_exceeded' }),
      ),
    );

    await expect(
      transferOwnership(ctx.deps, OWNER, WIDGET, { newOwnerUserId: INVITEE, confirmed: true }),
    ).rejects.toMatchObject({
      status: 409,
      code: 'ownership_transfer_widget_quota_exceeded',
      message: "The new owner's plan cannot fit another widget. No ownership changes were made.",
    });
    expect(ctx.widget.ownerId).toBe(OWNER);
    expect(ctx.collaborators.find((c) => c.userId === INVITEE)).toBeDefined();
    expect(ctx.collaborators.find((c) => c.userId === OWNER)).toBeUndefined();
    expect(ctx.audits).toHaveLength(0);
    expect(ctx.transport.sent).toHaveLength(0);
  });

  it('maps the database collaborator-quota rejection without implying seats were removed', async () => {
    const ctx = setup({ collaborators: [collab(INVITEE, 'editor', true)] });
    vi.spyOn(ctx.deps.store, 'mutate').mockRejectedValueOnce(
      new PostgrestError(
        'mutate',
        400,
        JSON.stringify({
          code: 'P0001',
          message: 'ownership_transfer_collaborator_quota_exceeded',
        }),
      ),
    );

    await expect(
      transferOwnership(ctx.deps, OWNER, WIDGET, { newOwnerUserId: INVITEE, confirmed: true }),
    ).rejects.toMatchObject({
      status: 409,
      code: 'ownership_transfer_collaborator_quota_exceeded',
      message:
        "The new owner's plan cannot fit this widget's current collaborators. No collaborators were removed.",
    });
    expect(ctx.transport.sent).toHaveLength(0);
  });

  it('maps a pending recipient rejection from the authoritative RPC to 409', async () => {
    const ctx = setup({ collaborators: [collab(INVITEE, 'editor', false)] });

    await expect(
      transferOwnership(ctx.deps, OWNER, WIDGET, { newOwnerUserId: INVITEE, confirmed: true }),
    ).rejects.toMatchObject({
      status: 409,
      code: 'ownership_transfer_target_not_accepted_collaborator',
    });
    expect(ctx.widget.ownerId).toBe(OWNER);
    expect(ctx.transport.sent).toHaveLength(0);
  });

  it('rethrows unknown store failures so the worker boundary sanitizes them as 500s', async () => {
    const ctx = setup({ collaborators: [collab(INVITEE, 'editor', true)] });
    const unknown = new PostgrestError(
      'mutate',
      500,
      JSON.stringify({ code: 'XX000', message: 'database exploded with sensitive detail' }),
    );
    vi.spyOn(ctx.deps.store, 'mutate').mockRejectedValueOnce(unknown);

    const failure = await transferOwnership(ctx.deps, OWNER, WIDGET, {
      newOwnerUserId: INVITEE,
      confirmed: true,
    }).catch((err: unknown) => err);
    expect(failure).toBe(unknown);
    expect(failure).not.toBeInstanceOf(CollaborationError);
  });

  it('rejects malformed UUID inputs before invoking the atomic RPC', async () => {
    const ctx = setup({ collaborators: [collab(INVITEE, 'editor', true)] });
    const transferSpy = vi.spyOn(ctx.deps.store, 'mutate');

    await expect(
      transferOwnership(ctx.deps, OWNER, 'not-a-widget', {
        newOwnerUserId: INVITEE,
        confirmed: true,
      }),
    ).rejects.toMatchObject({ status: 400, code: 'ownership_transfer_invalid_input' });
    await expect(
      transferOwnership(ctx.deps, OWNER, WIDGET, { newOwnerUserId: 'not-a-user', confirmed: true }),
    ).rejects.toMatchObject({ status: 400, code: 'ownership_transfer_invalid_input' });
    expect(transferSpy).not.toHaveBeenCalled();
  });
});

describe('listCollaborators', () => {
  it('is owner-only', async () => {
    const ctx = setup();
    await expect(listCollaborators(ctx.deps, INVITEE, WIDGET)).rejects.toBeInstanceOf(
      CollaborationError,
    );
  });

  it('returns the owner row plus collaborators with tier-limit context', async () => {
    const ctx = setup({ tier: 'standard', collaborators: [collab(INVITEE, 'viewer', true)] });
    const res = await listCollaborators(ctx.deps, OWNER, WIDGET);
    expect(res.collaborators).toHaveLength(2);
    expect(res.collaboratorLimit).toBe(5);
    expect(res.canInvite).toBe(true);
  });

  it('hydrates collaborator users with one batched store lookup', async () => {
    const ctx = setup({ collaborators: [collab(INVITEE, 'viewer', true)] });
    const batchSpy = vi.spyOn(ctx.deps.store, 'getUsersByIds');
    const individualSpy = vi.spyOn(ctx.deps.store, 'getUserById');

    await listCollaborators(ctx.deps, OWNER, WIDGET);

    expect(batchSpy).toHaveBeenCalledTimes(1);
    expect(batchSpy).toHaveBeenCalledWith([OWNER, INVITEE]);
    expect(individualSpy).not.toHaveBeenCalled();
  });
});

describe('soft-deleted widget collaboration guard', () => {
  const deletedAt = '2026-03-01T00:00:00.000Z';

  it('rejects collaborator listing for tombstoned widgets with 409', async () => {
    const ctx = setup({ deletedAt });
    await expect(listCollaborators(ctx.deps, OWNER, WIDGET)).rejects.toMatchObject({
      status: 409,
      message: TOMBSTONE_CONFLICT_MESSAGE,
    });
  });

  it('rejects inviting a collaborator for a tombstoned widget before writes or email', async () => {
    const ctx = setup({ deletedAt });
    await expect(
      inviteCollaborator(ctx.deps, OWNER, WIDGET, { email: 'invitee@example.com', role: 'editor' }),
    ).rejects.toMatchObject({ status: 409 });
    expect(ctx.collaborators).toHaveLength(0);
    expect(ctx.audits).toHaveLength(0);
    expect(ctx.transport.sent).toHaveLength(0);
  });

  it('rejects role changes and removals for tombstoned widgets before mutation', async () => {
    const ctx = setup({ deletedAt, collaborators: [collab(INVITEE, 'viewer', true)] });
    await expect(
      changeCollaboratorRole(ctx.deps, OWNER, WIDGET, INVITEE, 'editor'),
    ).rejects.toMatchObject({ status: 409 });
    await expect(removeCollaborator(ctx.deps, OWNER, WIDGET, INVITEE)).rejects.toMatchObject({
      status: 409,
    });
    expect(ctx.collaborators.find((c) => c.userId === INVITEE)?.role).toBe('viewer');
    expect(ctx.audits).toHaveLength(0);
  });

  it('rejects accepting a pending invite after the widget is tombstoned', async () => {
    const ctx = setup({ deletedAt, collaborators: [collab(INVITEE, 'editor', false)] });
    await expect(acceptInvite(ctx.deps, INVITEE, WIDGET)).rejects.toMatchObject({ status: 409 });
    expect(ctx.collaborators.find((c) => c.userId === INVITEE)?.accepted).toBe(false);
    expect(ctx.audits).toHaveLength(0);
    expect(ctx.transport.sent).toHaveLength(0);
  });

  it('rejects ownership transfer for tombstoned widgets before mutation or email', async () => {
    const ctx = setup({ deletedAt, collaborators: [collab(INVITEE, 'editor', true)] });
    await expect(
      transferOwnership(ctx.deps, OWNER, WIDGET, { newOwnerUserId: INVITEE, confirmed: true }),
    ).rejects.toMatchObject({ status: 409 });
    expect(ctx.widget.ownerId).toBe(OWNER);
    expect(ctx.audits).toHaveLength(0);
    expect(ctx.transport.sent).toHaveLength(0);
  });
});
