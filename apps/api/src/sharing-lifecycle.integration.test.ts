import { describe, expect, it } from 'vitest';
import type {
  CollaboratorsResponse,
  InvitationReview,
  OwnershipTransferView,
} from '@announceit/types';
import type { Env } from './env.js';
import worker from './index.js';

const url = process.env.SUPABASE_URL ?? '';
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
const anonKey = process.env.SUPABASE_ANON_KEY ?? '';
const mode = process.env.VERIFY_SHARING;
const run = describe.skipIf(mode !== 'local' && mode !== 'deployed');

const env: Env = {
  SUPABASE_URL: url,
  SUPABASE_SERVICE_ROLE_KEY: serviceKey,
  SUPABASE_ANON_KEY: anonKey,
  STRIPE_SECRET_KEY: '',
  WIDGET_INVITATIONS_ENABLED: 'true',
  ALLOWED_ORIGINS: 'https://develop.announceit-dashboard.pages.dev',
  ALLOW_DEV_AUTH: 'false',
};
const adminHeaders = {
  apikey: serviceKey,
  Authorization: `Bearer ${serviceKey}`,
  'Content-Type': 'application/json',
};

interface UserFixture {
  id: string;
  email: string;
  token: string;
}

function call(path: string, user?: UserFixture, body?: object, method = body ? 'POST' : 'GET') {
  const request = new Request(`https://announceit-api-dev.adam-amott-bcb.workers.dev${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(user ? { Authorization: `Bearer ${user.token}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  return mode === 'deployed' ? fetch(request) : worker.fetch(request, env);
}

async function json<T>(response: Response): Promise<T> {
  if (!response.ok)
    throw new Error(
      `Sharing test request failed with HTTP ${response.status}: ${await response.text()}`,
    );
  return (await response.json()) as T;
}

run('email invitation and recipient-confirmed ownership lifecycle', () => {
  it('reserves a seat, releases it on decline, binds acceptance, and transfers only with consent', async () => {
    const host = new URL(url).hostname;
    if (
      !['127.0.0.1', 'shxvcdyxphabegmtlsuh.supabase.co'].includes(host) ||
      (mode === 'deployed' && host !== 'shxvcdyxphabegmtlsuh.supabase.co')
    ) {
      throw new Error('Sharing verification requires local Supabase or the hosted dev project.');
    }

    const users: string[] = [];
    async function user(prefix: string): Promise<UserFixture> {
      const email = `${prefix}-${crypto.randomUUID()}@example.test`;
      const password = `Test-${crypto.randomUUID()}!`;
      const created = await json<{ id: string }>(
        await fetch(`${url}/auth/v1/admin/users`, {
          headers: adminHeaders,
          method: 'POST',
          body: JSON.stringify({ email, password, email_confirm: true }),
        }),
      );
      users.push(created.id);
      const { access_token: token } = await json<{ access_token: string }>(
        await fetch(`${url}/auth/v1/token?grant_type=password`, {
          headers: { apikey: anonKey, 'Content-Type': 'application/json' },
          method: 'POST',
          body: JSON.stringify({ email, password }),
        }),
      );
      return { id: created.id, email, token };
    }

    try {
      const owner = await user('sharing-owner');
      const recipient = await user('sharing-recipient');
      const [widget] = await json<Array<{ id: string }>>(
        await fetch(`${url}/rest/v1/widgets`, {
          headers: { ...adminHeaders, Prefer: 'return=representation' },
          method: 'POST',
          body: JSON.stringify({ owner_id: owner.id, name: 'Dev sharing fixture' }),
        }),
      );
      if (!widget) throw new Error('Widget fixture was not created');
      const path = `/widgets/${widget.id}`;

      const invite = async (email: string, role: 'viewer' | 'editor') => {
        const result = await json<CollaboratorsResponse>(
          await call(`${path}/collaborators`, owner, { email, role }),
        );
        const invitation = result.invitations?.find((item) => item.email === email);
        if (!invitation) throw new Error('Owner response omitted created invitation');
        expect(invitation.state).toBe('pending');
        expect(result.collaboratorCount).toBe(1);
        expect(invitation).not.toHaveProperty('token');
        const linkPath = `${path}/invitations/${invitation.id}/link`;
        expect((await call(linkPath, recipient)).status).toBe(403);
        const { url: link } = await json<{ url: string }>(await call(linkPath, owner));
        return { tokenPath: `/invites/${new URL(link).pathname.split('/').at(-1)}`, invitation };
      };

      const unknownEmail = `unregistered-${crypto.randomUUID()}@example.test`;
      const unknownInvite = await invite(unknownEmail, 'viewer');
      expect(
        (await call(`${path}/collaborators`, owner, { email: recipient.email, role: 'editor' }))
          .status,
      ).toBe(409);
      const review = await call(unknownInvite.tokenPath);
      expect(review.headers.get('Cache-Control')).toBe('no-store');
      expect(await json<InvitationReview>(review)).toMatchObject({
        viewer: 'anonymous',
        state: 'pending',
      });
      expect(
        (await call(`${unknownInvite.tokenPath}/decline`, undefined, { confirmed: false })).status,
      ).toBe(400);
      expect(
        (await call(`${unknownInvite.tokenPath}/decline`, undefined, { confirmed: true })).ok,
      ).toBe(true);

      const { tokenPath } = await invite(recipient.email, 'editor');
      expect((await call(`${tokenPath}/accept`, owner, {})).status).toBe(403);
      expect(await json<InvitationReview>(await call(tokenPath, recipient))).toMatchObject({
        viewer: 'recipient',
        role: 'editor',
        state: 'pending',
      });
      const accepts = await Promise.all([
        call(`${tokenPath}/accept`, recipient, {}),
        call(`${tokenPath}/accept`, recipient, {}),
      ]);
      expect(accepts.map((response) => response.status)).toEqual([200, 200]);
      expect((await call(tokenPath)).status).toBe(404);
      const members = await json<CollaboratorsResponse>(await call(`${path}/collaborators`, owner));
      expect(
        members.collaborators.filter((member) => member.userId === recipient.id),
      ).toMatchObject([{ accepted: true, role: 'editor' }]);

      const transfer = await json<OwnershipTransferView>(
        await call(`${path}/ownership`, owner, {
          newOwnerUserId: recipient.id,
          confirmed: true,
        }),
      );
      expect(transfer.state).toBe('pending');
      expect(
        await json<OwnershipTransferView>(await call(`${path}/ownership`, recipient)),
      ).toMatchObject({
        viewer: 'recipient',
        state: 'pending',
      });
      const confirmation = { transferId: transfer.id, action: 'accept', confirmed: true };
      expect((await call(`${path}/ownership/respond`, owner, confirmation)).status).toBe(404);
      expect(
        (await call(`${path}/ownership/respond`, recipient, { ...confirmation, confirmed: false }))
          .status,
      ).toBe(400);
      expect((await call(`${path}/ownership/respond`, recipient, confirmation)).ok).toBe(true);
      const transferred = await json<CollaboratorsResponse>(
        await call(`${path}/collaborators`, recipient),
      );
      expect(transferred.collaborators[0]).toMatchObject({ userId: recipient.id, role: 'owner' });
      expect(transferred.collaborators[1]).toMatchObject({ userId: owner.id, role: 'editor' });

      const updateDomains = (actor: UserFixture, domain: string) =>
        fetch(`${url}/rest/v1/widgets?id=eq.${widget.id}`, {
          method: 'PATCH',
          headers: {
            apikey: anonKey,
            Authorization: `Bearer ${actor.token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            config: {
              themeId: 'default',
              tokens: {},
              customCss: null,
              maxItems: 15,
              allowedDomains: [domain],
            },
          }),
        });
      expect((await updateDomains(owner, 'stolen-widget.example')).status).toBe(403);
      expect((await updateDomains(recipient, 'recipient.example')).status).toBe(204);
    } finally {
      // Delete the new owner first so widget and membership cascades don't race.
      for (const id of users.reverse()) {
        const response = await fetch(`${url}/auth/v1/admin/users/${id}`, {
          method: 'DELETE',
          headers: adminHeaders,
        });
        expect(response.ok, `Sharing fixture cleanup returned HTTP ${response.status}`).toBe(true);
      }
    }
  });
});
